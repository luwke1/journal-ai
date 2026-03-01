import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client'
import './index.css';
import { Group, Panel } from 'react-resizable-panels';
import ChatWidget from './components/ChatWidget';
import JournalView from './pages/Journals';
import Sidebar from './components/Sidebar';
import EditorPage from './pages/Editor';

const App = () => {
  const [activeView, setActiveView] = useState('journal');
  const [selectedJournal, setSelectedJournal] = useState(null);

  const renderContent = () => {
    // If a journal is selected, show the editor regardless of sidebar
    if (selectedJournal) {
      return (
        <EditorPage
          fileName={selectedJournal}
          onBack={() => setSelectedJournal(null)}
        />
      );
    }

    switch (activeView) {
      case 'journal':
        return <JournalView onOpenJournal={(file) => setSelectedJournal(file)} />;
      default:
        return <JournalView onOpenJournal={(file) => setSelectedJournal(file)} />;
    }
  };

  return (
    <>
      <div className='main-frame'>
        <Group>
          <Panel minSize={150} maxSize={250}>
            <Sidebar activeView={activeView} setActiveView={setActiveView} />
          </Panel>

          <Panel>
            <main style={{ margin: 24, height: '100%', overflowY: 'auto' }}>
              {renderContent()}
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