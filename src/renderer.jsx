import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client'
import './index.css';
import { Group, Panel } from 'react-resizable-panels';
import ChatWidget from './components/ChatWidget';

const App = () => {
  return (
    <>
      <div className='main-frame'>
        <Group>
          <Panel minSize={150} maxSize={250}>

            <div className='sidebar' style={{ backgroundColor: "#212121", width: "100%", height: "100%" }}>

            </div>
          </Panel>
          <Panel>
            <main style={{ padding: 24 }}>
              <h1>Journal AI — Prototype</h1>
              <p>Workspace placeholder. The chat widget is attached to the page.</p>
            </main>
          </Panel>
        </Group>

        <ChatWidget />
      </div>
    </>
  );
}


const root = createRoot(document.getElementById('root'));
root.render(<App />);