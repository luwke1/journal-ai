import React, { useState } from 'react';
import './JournalModal.css';

export default function JournalModal({ isOpen, onClose, onSubmit }) {
    const [formData, setFormData] = useState({
        title: '',
        type: 'journal',
        tags: ''
    });

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        // Pass the data back to the parent
        onSubmit(formData);
        // Reset local state for next time
        setFormData({ title: '', type: 'journal', tags: '' });
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <header className="modal-header">
                    <h2>New Entry</h2>
                    <button className="close-x" onClick={onClose}>&times;</button>
                </header>

                <form onSubmit={handleSubmit}>
                    <div className="input-group">
                        <label>Title</label>
                        <input
                            required
                            type="text"
                            placeholder="What's on your mind?"
                            value={formData.title}
                            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        />
                    </div>

                    <div className="input-group">
                        <label>Entry Type</label>
                        <select
                            value={formData.type}
                            onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                        >
                            <option value="journal">Journal</option>
                            <option value="dream">Dream</option>
                        </select>
                    </div>

                    <div className="input-group">
                        <label>Tags</label>
                        <input
                            type="text"
                            placeholder="e.g. productive, curious"
                            value={formData.tags}
                            onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                        />
                    </div>

                    <div className="modal-actions">
                        <button type="button" className="cancel-btn" onClick={onClose}>
                            Cancel
                        </button>
                        <button type="submit" className="submit-btn">
                            Create Entry
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}