import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client'
import './index.css';
import ChatWidget from './components/ChatWidget';

const App = () => {

  // Page registry removed to avoid referencing undefined components during prototype.
  // We'll add proper page components later as needed.

  return (
    <div>
      <main style={{padding: 24}}>
        <h1>Journal AI — Prototype</h1>
        <p>Workspace placeholder. The chat widget is attached to the page.</p>
      </main>
      <ChatWidget />
    </div>
  );
}


const root = createRoot(document.getElementById('root'));
root.render(<App />);