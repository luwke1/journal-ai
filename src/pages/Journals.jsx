import React, { useState, useEffect } from 'react';
import './Journals.css';
import JournalModal from '../components/JournalModal';

export default function JournalsPage({ onOpenJournal }) {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterType, setFilterType] = useState('all');

    const [entries, setEntries] = useState([]);

    useEffect(() => {
        loadJournals();
    }, []);

    const loadJournals = async () => {
        try {
            setEntries(await window.electronAPI.journals.list());
        } catch (err) {
            console.error('Failed to load journals:', err);
        }
    };

    const handleCreateEntry = async ({ title, type, tags }) => {
        const metadata = {
            title,
            type,
            date: new Date().toISOString().slice(0, 10),
            tags: tags.split(',').map(t => t.trim()).filter(Boolean),
        };
        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'entry';
        const fileName = `${slug}-${Date.now()}.md`;

        try {
            await window.electronAPI.journals.create({ fileName, metadata });
            setIsModalOpen(false);
            onOpenJournal?.(fileName);
        } catch (err) {
            alert(`Couldn't create entry: ${err.message}`);
        }
    };

    const filteredEntries = entries.filter(entry => {
        const q = searchQuery.toLowerCase();
        const matchesSearch = entry.title.toLowerCase().includes(q) ||
            entry.tags.some(tag => String(tag).toLowerCase().includes(q));
        const matchesType = filterType === 'all' || entry.type === filterType;
        return matchesSearch && matchesType;
    });

    return (
        <div className="journals-page">
            <header className="journals-header">
                <div className="header-title-group">
                    <h1>Journals</h1>
                    <button
                        className="add-journal-button"
                        onClick={() => setIsModalOpen(true)}
                    >
                        <span className="plus-icon">+</span>
                        <span className="button-text">New Entry</span>
                    </button>
                </div>
            </header>

            <div className="controls">
                <input
                    type="text"
                    placeholder="Search titles or tags..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
                <select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                    <option value="all">All Types</option>
                    <option value="journal">Journals</option>
                    <option value="dream">Dreams</option>
                </select>
            </div>

            <div className="journal-list">
                {filteredEntries.length > 0 ? (
                    filteredEntries.map(entry => (
                        <div key={entry.fileName} className="journal-card" onClick={() => onOpenJournal(entry.fileName)}>
                            <div className="card-content">
                                <h3>{entry.title}</h3>
                                {entry.tags.length > 0 && (
                                    <div className="tag-list">
                                        {entry.tags.map(tag => (
                                            <span key={tag} className="tag">#{tag}</span>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="card-meta">
                                <span className={`badge ${entry.type}`}>{entry.type}</span>
                                <span className="date">{entry.date}</span>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="no-results">No entries found. Time to write?</div>
                )}
            </div>

            <JournalModal 
                isOpen={isModalOpen} 
                onClose={() => setIsModalOpen(false)} 
                onSubmit={handleCreateEntry} 
            />
        </div>
    );
}