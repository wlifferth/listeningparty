import { useState } from 'react';
import { Album, Song } from '../types';
import { Trash2, Music, Search, Edit, Pencil } from 'lucide-react';
import AlbumSearch from './AlbumSearch';

interface Props {
  albums: Album[];
  onAddAlbum: (album: Album) => void;
  onUpdateAlbum: (album: Album) => void;
  onDeleteAlbum: (id: string) => void;
}

export default function AlbumManager({ albums, onAddAlbum, onUpdateAlbum, onDeleteAlbum }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<Album | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [songs, setSongs] = useState<Song[]>([]);
  const [songTitle, setSongTitle] = useState('');

  const addSong = () => {
    if (songTitle.trim()) {
      setSongs([...songs, {
        id: crypto.randomUUID(),
        title: songTitle,
        trackNumber: songs.length + 1,
      }]);
      setSongTitle('');
    }
  };

  const removeSong = (id: string) => {
    setSongs(songs.filter(s => s.id !== id).map((s, i) => ({ ...s, trackNumber: i + 1 })));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title && artist && songs.length > 0) {
      if (editingAlbum) {
        onUpdateAlbum({
          ...editingAlbum,
          title,
          artist,
          songs,
        });
      } else {
        onAddAlbum({
          id: crypto.randomUUID(),
          title,
          artist,
          songs,
        });
      }
      setTitle('');
      setArtist('');
      setSongs([]);
      setShowForm(false);
      setEditingAlbum(null);
    }
  };

  const handleAlbumFromSearch = (album: Album) => {
    onAddAlbum(album);
    setShowSearch(false);
  };

  const handleEditAlbum = (album: Album) => {
    setEditingAlbum(album);
    setTitle(album.title);
    setArtist(album.artist);
    setSongs([...album.songs]);
    setShowForm(true);
    setShowSearch(false);
  };

  const handleCancelEdit = () => {
    setShowForm(false);
    setEditingAlbum(null);
    setTitle('');
    setArtist('');
    setSongs([]);
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">Albums</h2>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setShowSearch(!showSearch);
              setShowForm(false);
            }}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Search size={20} />
            Search Albums
          </button>
          <button
            onClick={() => {
              setShowForm(!showForm);
              setShowSearch(false);
              setEditingAlbum(null);
              setTitle('');
              setArtist('');
              setSongs([]);
            }}
            className="flex items-center gap-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 transition-colors"
          >
            <Edit size={20} />
            Manual Entry
          </button>
        </div>
      </div>

      {showSearch && (
        <AlbumSearch
          onAlbumSelected={handleAlbumFromSearch}
          onCancel={() => setShowSearch(false)}
        />
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-gray-50 p-6 rounded-lg mb-6">
          <h3 className="text-lg font-bold mb-4">
            {editingAlbum ? 'Edit Album' : 'Add New Album'}
          </h3>
          <div className="grid gap-4 mb-4">
            <input
              type="text"
              placeholder="Album Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              required
            />
            <input
              type="text"
              placeholder="Artist"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              required
            />
          </div>

          <div className="mb-4">
            <h3 className="font-semibold mb-2">Songs</h3>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                placeholder="Song Title"
                value={songTitle}
                onChange={(e) => setSongTitle(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addSong())}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
              <button
                type="button"
                onClick={addSong}
                className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700"
              >
                Add Song
              </button>
            </div>
            <div className="space-y-2">
              {songs.map((song) => (
                <div key={song.id} className="flex items-center justify-between bg-white p-3 rounded-lg">
                  <span className="text-gray-700">
                    {song.trackNumber}. {song.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeSong(song.id)}
                    className="text-red-600 hover:text-red-800"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="bg-purple-600 text-white px-6 py-2 rounded-lg hover:bg-purple-700"
              disabled={!title || !artist || songs.length === 0}
            >
              {editingAlbum ? 'Update Album' : 'Save Album'}
            </button>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4">
        {albums.map((album) => (
          <div key={album.id} className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-lg transition-shadow">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="text-xl font-bold text-gray-800">{album.title}</h3>
                <p className="text-gray-600">{album.artist}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleEditAlbum(album)}
                  className="text-blue-600 hover:text-blue-800"
                  title="Edit album"
                >
                  <Pencil size={20} />
                </button>
                <button
                  onClick={() => onDeleteAlbum(album.id)}
                  className="text-red-600 hover:text-red-800"
                  title="Delete album"
                >
                  <Trash2 size={20} />
                </button>
              </div>
            </div>
            <div className="mt-3 space-y-1">
              {album.songs.map((song) => (
                <div key={song.id} className="flex items-center gap-2 text-sm text-gray-700">
                  <Music size={14} className="text-purple-500" />
                  <span>{song.trackNumber}. {song.title}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
