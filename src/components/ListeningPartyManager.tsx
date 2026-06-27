import { useState } from 'react';
import { Album, Reviewer, ListeningParty } from '../types';
import { Plus, Trash2, Play, CheckCircle, Calculator, Filter, Calendar } from 'lucide-react';
import { calculateAdjustedScoresGlobally } from '../utils/adjustedScoreCalculator';

interface Props {
  parties: ListeningParty[];
  albums: Album[];
  reviewers: Reviewer[];
  onAddParty: (party: ListeningParty) => void;
  onDeleteParty: (id: string) => void;
  onStartParty: (party: ListeningParty) => void;
  onUpdateParties: (parties: ListeningParty[]) => void;
}

export default function ListeningPartyManager({
  parties,
  albums,
  reviewers,
  onAddParty,
  onDeleteParty,
  onStartParty,
  onUpdateParties,
}: Props) {
  const [showForm, setShowForm] = useState(false);
  const [selectedAlbumId, setSelectedAlbumId] = useState('');
  const [selectedReviewerIds, setSelectedReviewerIds] = useState<string[]>([]);
  const [isCalculating, setIsCalculating] = useState(false);
  const [calculationProgress, setCalculationProgress] = useState(0);
  const [albumSearchQuery, setAlbumSearchQuery] = useState('');
  const [showAlbumDropdown, setShowAlbumDropdown] = useState(false);
  const [filterArtist, setFilterArtist] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'incomplete' | 'rated' | 'completed'>('all');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'rating-desc' | 'rating-asc'>('date-desc');
  const [editingDatePartyId, setEditingDatePartyId] = useState<string | null>(null);
  const [editDateValue, setEditDateValue] = useState('');

  const calculateReviewerFinalScore = (party: ListeningParty, reviewerId: string): number | null => {
    const reviewerSongRatings = party.songRatings.filter(r => r.reviewerId === reviewerId);
    if (reviewerSongRatings.length === 0) return null;
    
    const album = albums.find(a => a.id === party.albumId);
    if (!album || reviewerSongRatings.length !== album.songs.length) return null;
    
    const albumRating = party.albumRatings.find(ar => ar.reviewerId === reviewerId);
    if (!albumRating) return null;
    
    const avgSongScore = reviewerSongRatings.reduce((sum, r) => sum + (r.adjustedScore ?? r.rawScore), 0) / reviewerSongRatings.length;
    return (avgSongScore + albumRating.wholeAlbumScore) / 2;
  };

  const getReviewerCompletionStatus = (party: ListeningParty, reviewerId: string): 'completed' | 'rated' | 'incomplete' => {
    const album = albums.find(a => a.id === party.albumId);
    if (!album) return 'incomplete';
    
    const reviewerSongRatings = party.songRatings.filter(r => r.reviewerId === reviewerId);
    const albumRating = party.albumRatings.find(ar => ar.reviewerId === reviewerId);
    
    // Check if all songs are rated
    const allSongsRated = reviewerSongRatings.length === album.songs.length;
    
    // Check if has album rating
    const hasAlbumRating = albumRating !== undefined;
    
    if (!allSongsRated || !hasAlbumRating) {
      return 'incomplete';
    }
    
    // Check if all songs have at least one comparison
    const allSongsHaveComparisons = reviewerSongRatings.every(r => 
      r.betterThan.length > 0 || r.worseThan.length > 0
    );
    
    if (allSongsHaveComparisons) {
      return 'completed';
    }
    
    return 'rated';
  };

  const getPartyCompletionStatus = (party: ListeningParty): 'completed' | 'rated' | 'incomplete' => {
    const reviewerStatuses = party.reviewerIds.map(rid => getReviewerCompletionStatus(party, rid));
    
    // If all reviewers are completed, party is completed
    if (reviewerStatuses.every(s => s === 'completed')) {
      return 'completed';
    }
    
    // If all reviewers are at least rated, party is rated
    if (reviewerStatuses.every(s => s === 'rated' || s === 'completed')) {
      return 'rated';
    }
    
    return 'incomplete';
  };

  const calculateOverallPartyScore = (party: ListeningParty): number | null => {
    const reviewerScores = party.reviewerIds
      .map(rid => calculateReviewerFinalScore(party, rid))
      .filter((score): score is number => score !== null);
    
    if (reviewerScores.length === 0) return null;
    
    return reviewerScores.reduce((sum, score) => sum + score, 0) / reviewerScores.length;
  };

  const toggleReviewer = (id: string) => {
    setSelectedReviewerIds(prev =>
      prev.includes(id) ? prev.filter(rid => rid !== id) : [...prev, id]
    );
  };

  const handleCalculateAllScores = async () => {
    setIsCalculating(true);
    setCalculationProgress(50);

    // Run global Monte Carlo calculation across all parties
    const updatedParties = calculateAdjustedScoresGlobally(parties);
    
    setCalculationProgress(100);
    
    // Update all parties at once
    onUpdateParties(updatedParties);
    
    // Small delay to show completion
    await new Promise(resolve => setTimeout(resolve, 500));

    setIsCalculating(false);
    setCalculationProgress(0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedAlbumId && selectedReviewerIds.length > 0) {
      onAddParty({
        id: crypto.randomUUID(),
        albumId: selectedAlbumId,
        reviewerIds: selectedReviewerIds,
        date: new Date().toISOString(),
        songRatings: [],
        albumRatings: [],
        status: 'in-progress',
        currentSongIndex: 0,
        currentReviewerIndex: 0,
      });
      setSelectedAlbumId('');
      setSelectedReviewerIds([]);
      setAlbumSearchQuery('');
      setShowForm(false);
    }
  };

  const handleCancelForm = () => {
    setShowForm(false);
    setSelectedAlbumId('');
    setSelectedReviewerIds([]);
    setAlbumSearchQuery('');
    setShowAlbumDropdown(false);
  };

  const handleEditDate = (partyId: string, currentDate: string) => {
    setEditingDatePartyId(partyId);
    // Convert ISO string to YYYY-MM-DD format for input
    const dateObj = new Date(currentDate);
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    setEditDateValue(`${year}-${month}-${day}`);
  };

  const handleSaveDate = (partyId: string) => {
    if (!editDateValue) return;
    
    const updatedParties = parties.map(p => 
      p.id === partyId ? { ...p, date: new Date(editDateValue).toISOString() } : p
    );
    onUpdateParties(updatedParties);
    setEditingDatePartyId(null);
    setEditDateValue('');
  };

  const handleCancelDateEdit = () => {
    setEditingDatePartyId(null);
    setEditDateValue('');
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">Listening Parties</h2>
        <div className="flex gap-3">
          <button
            onClick={handleCalculateAllScores}
            disabled={isCalculating || parties.length === 0}
            className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            title="Calculate adjusted scores for all parties using Monte Carlo algorithm"
          >
            <Calculator size={20} />
            {isCalculating ? 'Calculating...' : 'Calculate Adjusted Scores'}
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 transition-colors"
            disabled={albums.length === 0 || reviewers.length === 0}
          >
            <Plus size={20} />
            New Party
          </button>
        </div>
      </div>

      {isCalculating && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex items-center justify-between mb-2">
            <p className="text-blue-800 font-semibold">Calculating adjusted scores...</p>
            <p className="text-blue-600 text-sm">{Math.round(calculationProgress)}%</p>
          </div>
          <div className="w-full bg-blue-200 rounded-full h-2.5">
            <div 
              className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${calculationProgress}%` }}
            ></div>
          </div>
        </div>
      )}

      {albums.length === 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <p className="text-yellow-800">Add some albums first to create a listening party!</p>
        </div>
      )}

      {reviewers.length === 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <p className="text-yellow-800">Add some reviewers first to create a listening party!</p>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-gray-50 p-6 rounded-lg mb-6">
          <div className="mb-4">
            <label className="block text-sm font-semibold mb-2">Select Album</label>
            <div className="relative">
              <input
                type="text"
                value={albumSearchQuery}
                onChange={(e) => {
                  setAlbumSearchQuery(e.target.value);
                  setShowAlbumDropdown(true);
                  if (!e.target.value) setSelectedAlbumId('');
                }}
                onFocus={() => setShowAlbumDropdown(true)}
                placeholder="Search for an album..."
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                required={!selectedAlbumId}
              />
              {showAlbumDropdown && (() => {
                const filteredAlbums = albums.filter(album => {
                  const searchLower = albumSearchQuery.toLowerCase();
                  return album.title.toLowerCase().includes(searchLower) || 
                         album.artist.toLowerCase().includes(searchLower);
                });
                
                return filteredAlbums.length > 0 ? (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                    {filteredAlbums.map((album) => {
                      const isSelected = selectedAlbumId === album.id;
                      return (
                        <button
                          key={album.id}
                          type="button"
                          onClick={() => {
                            setSelectedAlbumId(album.id);
                            setAlbumSearchQuery(`${album.title} - ${album.artist}`);
                            setShowAlbumDropdown(false);
                          }}
                          className={`w-full text-left px-4 py-2 hover:bg-purple-50 transition-colors ${
                            isSelected ? 'bg-purple-100 font-semibold' : ''
                          }`}
                        >
                          <div className="font-medium">{album.title}</div>
                          <div className="text-sm text-gray-600">{album.artist}</div>
                        </button>
                      );
                    })}
                  </div>
                ) : null;
              })()}
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-semibold mb-2">Select Reviewers</label>
            <div className="grid grid-cols-2 gap-2">
              {reviewers.map((reviewer) => (
                <button
                  key={reviewer.id}
                  type="button"
                  onClick={() => toggleReviewer(reviewer.id)}
                  className={`flex items-center gap-2 p-3 rounded-lg border-2 transition-all ${
                    selectedReviewerIds.includes(reviewer.id)
                      ? 'border-purple-600 bg-purple-50'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div
                    className="w-8 h-8 rounded-full"
                    style={{ backgroundColor: reviewer.color }}
                  />
                  <span className="font-medium">{reviewer.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="bg-purple-600 text-white px-6 py-2 rounded-lg hover:bg-purple-700"
              disabled={!selectedAlbumId || selectedReviewerIds.length === 0}
            >
              Create Party
            </button>
            <button
              type="button"
              onClick={handleCancelForm}
              className="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="mb-6 flex gap-4 items-center flex-wrap">
        <div className="flex items-center gap-2">
          <Filter size={20} className="text-gray-600" />
          <select
            value={filterArtist}
            onChange={(e) => setFilterArtist(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          >
            <option value="all">All Artists</option>
            {Array.from(new Set(albums.map(a => a.artist))).sort().map(artist => (
              <option key={artist} value={artist}>{artist}</option>
            ))}
          </select>
        </div>
        
        <div className="flex items-center gap-2">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          >
            <option value="all">All Statuses</option>
            <option value="incomplete">Incomplete</option>
            <option value="rated">Rated</option>
            <option value="completed">Completed</option>
          </select>
        </div>
        
        <div className="flex items-center gap-2">
          <label className="text-sm font-semibold text-gray-700">Sort by:</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          >
            <option value="date-desc">Newest First</option>
            <option value="date-asc">Oldest First</option>
            <option value="rating-desc">Highest Rated</option>
            <option value="rating-asc">Lowest Rated</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4">
        {(() => {
          // Filter parties
          let filteredParties = parties;
          
          // Filter by artist
          if (filterArtist !== 'all') {
            filteredParties = filteredParties.filter(party => {
              const album = albums.find(a => a.id === party.albumId);
              return album?.artist === filterArtist;
            });
          }
          
          // Filter by status
          if (filterStatus !== 'all') {
            filteredParties = filteredParties.filter(party => {
              const status = getPartyCompletionStatus(party);
              return status === filterStatus;
            });
          }
          
          // Sort parties
          const sortedParties = [...filteredParties].sort((a, b) => {
            switch (sortBy) {
              case 'date-desc':
                return new Date(b.date).getTime() - new Date(a.date).getTime();
              case 'date-asc':
                return new Date(a.date).getTime() - new Date(b.date).getTime();
              case 'rating-desc': {
                const scoreA = calculateOverallPartyScore(a) ?? -1;
                const scoreB = calculateOverallPartyScore(b) ?? -1;
                return scoreB - scoreA;
              }
              case 'rating-asc': {
                const scoreA = calculateOverallPartyScore(a) ?? 11;
                const scoreB = calculateOverallPartyScore(b) ?? 11;
                return scoreA - scoreB;
              }
              default:
                return 0;
            }
          });
          
          return sortedParties.map((party) => {
          const album = albums.find(a => a.id === party.albumId);
          const partyReviewers = reviewers.filter(r => party.reviewerIds.includes(r.id));
          
          return (
            <div
              key={party.id}
              className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-lg transition-shadow"
            >
              <div className="flex justify-between items-start mb-3">
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xl font-bold text-gray-800">
                      {album?.title || 'Unknown Album'}
                    </h3>
                    {(() => {
                      const completionStatus = getPartyCompletionStatus(party);
                      if (completionStatus === 'completed') {
                        return (
                          <span className="flex items-center gap-1 bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-semibold border border-green-300">
                            <CheckCircle size={16} />
                            Completed
                          </span>
                        );
                      } else if (completionStatus === 'rated') {
                        return (
                          <span className="flex items-center gap-1 bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm font-semibold border border-blue-300">
                            <CheckCircle size={16} />
                            Rated
                          </span>
                        );
                      }
                      return null;
                    })()}
                    {party.status === 'completed' && (() => {
                      const overallScore = calculateOverallPartyScore(party);
                      return overallScore !== null ? (
                        <div className="bg-gradient-to-r from-purple-500 to-blue-500 text-white px-4 py-2 rounded-full font-bold text-lg shadow-lg">
                          {overallScore.toFixed(1)}
                        </div>
                      ) : null;
                    })()}
                  </div>
                  <p className="text-gray-600">{album?.artist}</p>
                  <div className="flex items-center gap-2 mt-1">
                    {editingDatePartyId === party.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          value={editDateValue}
                          onChange={(e) => setEditDateValue(e.target.value)}
                          className="px-2 py-1 border border-purple-300 rounded text-sm focus:ring-2 focus:ring-purple-500"
                          autoFocus
                        />
                        <button
                          onClick={() => handleSaveDate(party.id)}
                          className="text-green-600 hover:text-green-800 text-sm font-semibold"
                        >
                          Save
                        </button>
                        <button
                          onClick={handleCancelDateEdit}
                          className="text-gray-600 hover:text-gray-800 text-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm text-gray-500">
                          {new Date(party.date).toLocaleDateString()}
                        </p>
                        <button
                          onClick={() => handleEditDate(party.id, party.date)}
                          className="text-gray-400 hover:text-gray-600"
                          title="Edit date"
                        >
                          <Calendar size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onStartParty(party)}
                    className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700"
                  >
                    <Play size={18} />
                    {party.status === 'completed' ? 'Edit' : party.songRatings.length > 0 ? 'Continue' : 'Start'}
                  </button>
                  <button
                    onClick={() => onDeleteParty(party.id)}
                    className="text-red-600 hover:text-red-800"
                  >
                    <Trash2 size={20} />
                  </button>
                </div>
              </div>
              <div className="flex gap-2 flex-wrap">
                {partyReviewers.map((reviewer) => {
                  const reviewerScore = party.status === 'completed' ? calculateReviewerFinalScore(party, reviewer.id) : null;
                  const reviewerStatus = getReviewerCompletionStatus(party, reviewer.id);
                  
                  return (
                    <div
                      key={reviewer.id}
                      className="flex items-center gap-2 px-3 py-1 rounded-full text-sm text-white font-semibold"
                      style={{ backgroundColor: reviewer.color }}
                    >
                      {reviewer.name}
                      {reviewerStatus === 'completed' && (
                        <span className="bg-white bg-opacity-40 px-1.5 py-0.5 rounded-full text-xs" title="All songs rated with comparisons + album rating">
                          ✓✓
                        </span>
                      )}
                      {reviewerStatus === 'rated' && (
                        <span className="bg-white bg-opacity-40 px-1.5 py-0.5 rounded-full text-xs" title="All songs rated + album rating">
                          ✓
                        </span>
                      )}
                      {reviewerScore !== null && (
                        <span className="bg-white bg-opacity-30 px-2 py-0.5 rounded-full text-xs">
                          {reviewerScore.toFixed(1)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
          });
        })()}
      </div>
    </div>
  );
}
