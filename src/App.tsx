import { useState, useEffect } from 'react';
import { Album, Reviewer, ListeningParty, AppData } from './types';
import AlbumManager from './components/AlbumManager';
import ReviewerManager from './components/ReviewerManager';
import ListeningPartyManager from './components/ListeningPartyManager';
import PartySessionTable from './components/PartySessionTable';
import { Music, Users, PartyPopper, Download } from 'lucide-react';

function App() {
  const [data, setData] = useState<AppData>({
    albums: [],
    reviewers: [],
    listeningParties: [],
  });
  const [activeTab, setActiveTab] = useState<'albums' | 'reviewers' | 'parties'>('albums');
  const [activeParty, setActiveParty] = useState<ListeningParty | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    if (window.electronAPI) {
      const loaded = await window.electronAPI.loadData();
      if (loaded) {
        setData(loaded);
      }
    }
  };

  const saveData = async (newData: AppData) => {
    setData(newData);
    if (window.electronAPI) {
      await window.electronAPI.saveData(newData);
    }
  };

  const addAlbum = (album: Album) => {
    saveData({ ...data, albums: [...data.albums, album] });
  };

  const updateAlbum = (album: Album) => {
    saveData({ ...data, albums: data.albums.map(a => a.id === album.id ? album : a) });
  };

  const deleteAlbum = (id: string) => {
    saveData({ ...data, albums: data.albums.filter(a => a.id !== id) });
  };

  const addReviewer = (reviewer: Reviewer) => {
    saveData({ ...data, reviewers: [...data.reviewers, reviewer] });
  };

  const updateReviewer = (reviewer: Reviewer) => {
    saveData({ ...data, reviewers: data.reviewers.map(r => r.id === reviewer.id ? reviewer : r) });
  };

  const deleteReviewer = (id: string) => {
    saveData({ ...data, reviewers: data.reviewers.filter(r => r.id !== id) });
  };

  const addListeningParty = (party: ListeningParty) => {
    saveData({ ...data, listeningParties: [...data.listeningParties, party] });
  };

  const updateListeningParty = (party: ListeningParty) => {
    console.log('updateListeningParty called with:', party);
    const updatedData = {
      ...data,
      listeningParties: data.listeningParties.map(p => p.id === party.id ? party : p),
    };
    console.log('Updated data:', updatedData);
    saveData(updatedData);
    // Also update activeParty if it's the same party
    if (activeParty && activeParty.id === party.id) {
      setActiveParty(party);
    }
  };

  const updateAllListeningParties = (parties: ListeningParty[]) => {
    console.log('updateAllListeningParties called with:', parties.length, 'parties');
    saveData({ ...data, listeningParties: parties });
    // Also update activeParty if it exists in the new parties
    if (activeParty) {
      const updatedActiveParty = parties.find(p => p.id === activeParty.id);
      if (updatedActiveParty) {
        setActiveParty(updatedActiveParty);
      }
    }
  };

  const deleteListeningParty = (id: string) => {
    saveData({ ...data, listeningParties: data.listeningParties.filter(p => p.id !== id) });
  };

  const startParty = (party: ListeningParty) => {
    setActiveParty(party);
  };

  const exitParty = () => {
    setActiveParty(null);
  };

  const exportData = () => {
    const dataStr = JSON.stringify(data, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    link.download = `listening-party-export-${timestamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (activeParty) {
    return (
      <PartySessionTable
        party={activeParty}
        album={data.albums.find(a => a.id === activeParty.albumId)!}
        reviewers={data.reviewers.filter(r => activeParty.reviewerIds.includes(r.id))}
        allAlbums={data.albums}
        allParties={data.listeningParties}
        onUpdate={updateListeningParty}
        onExit={exitParty}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 to-blue-50">
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-8">
          <div className="flex-1"></div>
          <h1 className="text-4xl font-bold text-gray-800 text-center">
            🎵 Listening Party
          </h1>
          <div className="flex-1 flex justify-end">
            <button
              onClick={exportData}
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors shadow-md"
              title="Export all data to JSON file"
            >
              <Download size={20} />
              Export Data
            </button>
          </div>
        </div>

        <div className="flex gap-4 mb-6 justify-center">
          <button
            onClick={() => setActiveTab('albums')}
            className={`flex items-center gap-2 px-6 py-3 rounded-lg font-semibold transition-all ${
              activeTab === 'albums'
                ? 'bg-purple-600 text-white shadow-lg'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            <Music size={20} />
            Albums
          </button>
          <button
            onClick={() => setActiveTab('reviewers')}
            className={`flex items-center gap-2 px-6 py-3 rounded-lg font-semibold transition-all ${
              activeTab === 'reviewers'
                ? 'bg-purple-600 text-white shadow-lg'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            <Users size={20} />
            Reviewers
          </button>
          <button
            onClick={() => setActiveTab('parties')}
            className={`flex items-center gap-2 px-6 py-3 rounded-lg font-semibold transition-all ${
              activeTab === 'parties'
                ? 'bg-purple-600 text-white shadow-lg'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            <PartyPopper size={20} />
            Listening Parties
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-xl p-6">
          {activeTab === 'albums' && (
            <AlbumManager
              albums={data.albums}
              onAddAlbum={addAlbum}
              onUpdateAlbum={updateAlbum}
              onDeleteAlbum={deleteAlbum}
            />
          )}
          {activeTab === 'reviewers' && (
            <ReviewerManager
              reviewers={data.reviewers}
              onAddReviewer={addReviewer}
              onUpdateReviewer={updateReviewer}
              onDeleteReviewer={deleteReviewer}
            />
          )}
          {activeTab === 'parties' && (
            <ListeningPartyManager
              parties={data.listeningParties}
              albums={data.albums}
              reviewers={data.reviewers}
              onAddParty={addListeningParty}
              onDeleteParty={deleteListeningParty}
              onStartParty={startParty}
              onUpdateParties={updateAllListeningParties}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
