import React, { useCallback, useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import './Editor.css';
import EditorMenuBar from '../components/EditorMenuBar';

export default function EditorPage({ fileName, onBack }) {
    const [metadata, setMetadata] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    // 'clean' | 'dirty' | 'saving' | 'saved' | 'error'
    const [saveState, setSaveState] = useState('clean');

    const editor = useEditor({
        extensions: [StarterKit],
        content: '',
        onUpdate: () => setSaveState('dirty'),
    });

    useEffect(() => {
        if (!editor) return;
        let cancelled = false;

        window.electronAPI.journals.read(fileName)
            .then(({ metadata, content }) => {
                if (cancelled) return;
                setMetadata(metadata);
                // emitUpdate=false so loading doesn't immediately mark it dirty
                editor.commands.setContent(content, { emitUpdate: false });
            })
            .catch(err => !cancelled && setLoadError(err.message))
            .finally(() => !cancelled && setLoading(false));

        return () => { cancelled = true; };
    }, [fileName, editor]);

    const save = useCallback(async () => {
        if (!editor || !metadata) return;
        setSaveState('saving');
        try {
            await window.electronAPI.journals.update({ fileName, metadata, content: editor.getHTML() });
            setSaveState('saved');
        } catch (err) {
            console.error('Save failed:', err);
            setSaveState('error');
        }
    }, [editor, fileName, metadata]);

    useEffect(() => {
        const onKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault();
                save();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [save]);

    const handleBack = () => {
        if (saveState === 'dirty' && !confirm('You have unsaved changes. Leave anyway?')) return;
        onBack();
    };

    const handleDelete = async () => {
        if (!confirm(`Delete "${metadata?.title}"? This can't be undone.`)) return;
        try {
            await window.electronAPI.journals.remove(fileName);
            onBack();
        } catch (err) {
            alert(`Couldn't delete: ${err.message}`);
        }
    };

    if (loading) return <div className="editor-loading">Loading journal...</div>;
    if (loadError) return <div className="editor-loading">Couldn't open this journal: {loadError}</div>;

    const statusText = { saving: 'Saving...', saved: 'Saved', error: 'Save failed', dirty: 'Unsaved changes' }[saveState];

    return (
        <div className="editor-page">
            <header className="editor-header">
                <button onClick={handleBack} className="back-btn">← Back</button>
                <div className="header-info">
                    <h2>{metadata?.title}</h2>
                    <span className="editor-date">{String(metadata?.date ?? '').slice(0, 10)}</span>
                </div>
                <div className="editor-actions">
                    {statusText && <span className={`save-status ${saveState}`}>{statusText}</span>}
                    <button onClick={handleDelete} className="delete-btn">Delete</button>
                    <button onClick={save} className="save-btn" disabled={saveState === 'saving'}>Save</button>
                </div>
            </header>

            <EditorMenuBar editor={editor} />

            <div className="editor-container">
                <EditorContent editor={editor} />
            </div>
        </div>
    );
}
