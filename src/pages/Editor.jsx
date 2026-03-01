import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import './Editor.css';
import EditorMenuBar from '../components/EditorMenuBar';

export default function EditorPage({ fileName, onBack }) {
    const [metadata, setMetadata] = useState(null);
    const [loading, setLoading] = useState(true);

    console.log(fileName, "is the file being loaded in EditorPage?");

    const editor = useEditor({
        extensions: [StarterKit],
        content: '',
        onUpdate: ({ editor }) => {
            // Optional: Auto-save logic could go here
        },
    });

    useEffect(() => {
        const loadFile = async () => {
            const res = await window.electronAPI.readJournal(fileName);
            if (res.success) {
                setMetadata(res.metadata);
                editor?.commands.setContent(res.content);
            }
            setLoading(false);
        };
        if (editor) loadFile();
    }, [fileName, editor]);

    const handleSave = async () => {
        const content = editor.getHTML(); // Or use a markdown parser
        const res = await window.electronAPI.updateJournal({
            fileName,
            metadata,
            content
        });
        if (res.success) alert("Saved!");
    };

    if (loading) return <div className="editor-loading">Loading Journal...</div>;

    return (
        <div className="editor-page">
            <header className="editor-header">
                <button onClick={onBack} className="back-btn">← Back</button>
                <div className="header-info">
                    <h2>{metadata?.title}</h2>
                    <span className="editor-date">{metadata?.date}</span>
                </div>
                <button onClick={handleSave} className="save-btn">Save</button>
            </header>

            <EditorMenuBar editor={editor} />

            <div className="editor-container">
                <EditorContent editor={editor} />
            </div>
        </div>
    );
}