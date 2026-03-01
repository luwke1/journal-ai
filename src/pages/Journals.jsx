import React, { useState, useEffect } from 'react';
import './Journals.css';

export default function JournalsPage({ onOpenJournal }) {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterType, setFilterType] = useState('all');

    // Real State: Initialize as an empty array
    const [entries, setEntries] = useState([]);

    // Form State
    const [formData, setFormData] = useState({
        title: '',
        type: 'journal',
        tags: ''
    });

    // --- 1. Load data on mount ---
    useEffect(() => {
        loadJournals();
    }, []);

    const loadJournals = async () => {
        try {
            const data = await window.electronAPI.getJournals();
            // Sort by date descending (newest first)
            const sortedData = data.sort((a, b) => new Date(b.date) - new Date(a.date));
            setEntries(sortedData);
        } catch (error) {
            console.error("Failed to fetch journals:", error);
        }
    };

    const handleCreateEntry = async (e) => {
        e.preventDefault();

        const metadata = {
            title: formData.title,
            type: formData.type,
            date: new Date().toISOString().split('T')[0],
            tags: formData.tags.split(',').map(tag => tag.trim()).filter(t => t !== "")
        };

        const safeTitle = formData.title.replace(/[^a-z0-9]/gi, '-').toLowerCase();
        const fileName = `${safeTitle}-${Date.now()}.md`;

        const response = await window.electronAPI.createJournal({
            fileName,
            metadata
        });

        if (response.success) {
            setIsModalOpen(false);
            setFormData({ title: '', type: 'journal', tags: '' });
            await loadJournals();

            // This is the trigger to open the new file immediately
            if (onOpenJournal) onOpenJournal(fileName);
        } else {
            alert(`Failed to save: ${response.error}`);
        }
    };

    const filteredEntries = entries.filter(entry => {
        const matchesSearch = entry.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            entry.tags?.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()));
        const matchesType = filterType === 'all' || entry.type === filterType;
        return matchesSearch && matchesType;
    });

    return (
        <div className="journals-page">
            <header className="journals-header">
                <h1>Journals</h1>
                <button
                    className='add-journal-button'
                    onClick={() => setIsModalOpen(true)}
                >
                    + New Entry
                </button>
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
                    filteredEntries.map((entry, index) => (
                        <div key={entry.fileName || index} className="journal-card" onClick={() => onOpenJournal(entry.fileName)}>
                            <div className="card-content">
                                <h3>{entry.title}</h3>
                                {entry.tags?.length > 0 && (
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

            {/* Modal Logic remains the same */}
            {isModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h2>New Entry</h2>
                        <form onSubmit={handleCreateEntry}>
                            <label>Title</label>
                            <input
                                required
                                type="text"
                                placeholder="Give it a name..."
                                value={formData.title}
                                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                            />

                            <label>Type</label>
                            <select
                                value={formData.type}
                                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                            >
                                <option value="journal">Journal</option>
                                <option value="dream">Dream</option>
                            </select>

                            <label>Tags (comma separated)</label>
                            <input
                                type="text"
                                placeholder="e.g. happy, productivity"
                                value={formData.tags}
                                onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                            />

                            <div className="modal-actions">
                                <button type="button" onClick={() => setIsModalOpen(false)}>Cancel</button>
                                <button type="submit" className="submit-btn">Create</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}