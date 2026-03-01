import React from 'react';

const Sidebar = ({ activeView, setActiveView }) => {
  const menuItems = [
    { id: 'journals', label: 'Journals', icon: '' },
    { id: 'personal', label: 'Personal', icon: '' },
    { id: 'goals', label: 'Goals', icon: '' },
    { id: 'documents', label: 'Documents', icon: '' },
  ];

  return (
    <div className='sidebar' style={{ backgroundColor: "#212121", height: "100%", width: "100%", padding: '1rem' }}>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveView(item.id)}
            style={{
              background: activeView === item.id ? '#383838' : 'transparent',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              padding: '12px',
              textAlign: 'left',
              cursor: 'pointer',
              transition: 'background 0.2s'
            }}
          >
            <span style={{ marginRight: '10px' }}>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
};

export default Sidebar;