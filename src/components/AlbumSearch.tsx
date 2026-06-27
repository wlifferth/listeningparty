import { useState } from 'react';
import { Search, Loader, Plus } from 'lucide-react';
import { searchAlbums, getAlbumDetails } from '../services/musicbrainz';
import { Album, Song } from '../types';

interface SearchResult {
  id: string;
  title: string;
  artist: string;
  date?: string;
  trackCount?: number;
}

interface Props {
  onAlbumSelected: (album: Album) => void;
  onCancel: () => void;
}

export default function AlbumSearch({ onAlbumSelected, onCancel }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const searchResults = await searchAlbums(query);
      setResults(searchResults);
      if (searchResults.length === 0) {
        setError('No albums found. Try a different search term.');
      }
    } catch (err) {
      setError('Failed to search albums. Please try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAlbum = async (result: SearchResult) => {
    setLoadingDetails(true);
    setError(null);
    try {
      const details = await getAlbumDetails(result.id);
      if (details && details.tracks.length > 0) {
        const album: Album = {
          id: crypto.randomUUID(),
          title: details.title,
          artist: details.artist,
          songs: details.tracks.map((track): Song => ({
            id: crypto.randomUUID(),
            title: track.title,
            trackNumber: track.position,
          })),
        };
        onAlbumSelected(album);
      } else {
        setError('Could not load album details. Please try manual entry.');
      }
    } catch (err) {
      setError('Failed to load album details. Please try again.');
      console.error(err);
    } finally {
      setLoadingDetails(false);
    }
  };

  return (
    <div className="bg-gray-50 p-6 rounded-lg">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-xl font-bold text-gray-800">Search MusicBrainz</h3>
        <button
          onClick={onCancel}
          className="text-gray-600 hover:text-gray-800"
        >
          Cancel
        </button>
      </div>

      <form onSubmit={handleSearch} className="mb-4">
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Search for album or artist..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="flex items-center gap-2 bg-purple-600 text-white px-6 py-2 rounded-lg hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
          >
            {loading ? <Loader size={20} className="animate-spin" /> : <Search size={20} />}
            Search
          </button>
        </div>
      </form>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {loadingDetails && (
        <div className="flex items-center justify-center py-8">
          <Loader size={32} className="animate-spin text-purple-600" />
          <span className="ml-3 text-gray-600">Loading album details...</span>
        </div>
      )}

      {!loadingDetails && results.length > 0 && (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {results.map((result) => (
            <div
              key={result.id}
              className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <h4 className="font-bold text-gray-800">{result.title}</h4>
                  <p className="text-gray-600">{result.artist}</p>
                  <div className="flex gap-4 mt-1 text-sm text-gray-500">
                    {result.date && <span>{result.date.split('-')[0]}</span>}
                    {result.trackCount && <span>{result.trackCount} tracks</span>}
                  </div>
                </div>
                <button
                  onClick={() => handleSelectAlbum(result)}
                  className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 ml-4"
                >
                  <Plus size={18} />
                  Add
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 text-sm text-gray-500 text-center">
        <p>Powered by MusicBrainz - Rate limit: 1 request per second</p>
      </div>
    </div>
  );
}
