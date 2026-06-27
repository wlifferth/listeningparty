import { useState, useEffect } from 'react';
import { Album, Reviewer, ListeningParty, SongRating } from '../types';
import { ArrowLeft, ArrowRight, CheckCircle } from 'lucide-react';

interface Props {
  party: ListeningParty;
  album: Album;
  reviewers: Reviewer[];
  onUpdate: (party: ListeningParty) => void;
  onExit: () => void;
  allSongRatings: SongRating[];
}

export default function PartySession({ party, album, reviewers, onUpdate, onExit, allSongRatings }: Props) {
  const [currentSongIndex, setCurrentSongIndex] = useState(party.currentSongIndex || 0);
  const [currentReviewerIndex, setCurrentReviewerIndex] = useState(party.currentReviewerIndex || 0);
  const [rawScore, setRawScore] = useState<number | null>(null);
  const [comparisons, setComparisons] = useState<{ songId: string; better: boolean }[]>([]);
  const [showComparisons, setShowComparisons] = useState(false);
  const [albumScore, setAlbumScore] = useState<number | null>(null);
  const [showAlbumRating, setShowAlbumRating] = useState(false);

  const currentSong = album.songs[currentSongIndex];
  const currentReviewer = reviewers[currentReviewerIndex];

  const getReviewerPreviousRatings = (reviewerId: string): SongRating[] => {
    return allSongRatings.filter(r => r.reviewerId === reviewerId && r.songId !== currentSong.id);
  };

  const selectComparisonSongs = (targetScore: number, previousRatings: SongRating[]): SongRating[] => {
    if (previousRatings.length === 0) return [];
    
    const sortedByDistance = [...previousRatings].sort((a, b) => {
      const scoreA = a.adjustedScore ?? a.rawScore;
      const scoreB = b.adjustedScore ?? b.rawScore;
      return Math.abs(scoreA - targetScore) - Math.abs(scoreB - targetScore);
    });

    return sortedByDistance.slice(0, Math.min(3, sortedByDistance.length));
  };

  const calculateAdjustedScore = (
    rawScore: number,
    betterThan: string[],
    worseThan: string[],
    allRatings: SongRating[]
  ): number => {
    let adjustedScore = rawScore;
    let adjustmentCount = 0;

    betterThan.forEach(songId => {
      const rating = allRatings.find(r => r.songId === songId && r.reviewerId === currentReviewer.id);
      if (rating) {
        const theirScore = rating.adjustedScore ?? rating.rawScore;
        if (adjustedScore <= theirScore) {
          adjustedScore += (theirScore - adjustedScore + 0.5);
          adjustmentCount++;
        }
      }
    });

    worseThan.forEach(songId => {
      const rating = allRatings.find(r => r.songId === songId && r.reviewerId === currentReviewer.id);
      if (rating) {
        const theirScore = rating.adjustedScore ?? rating.rawScore;
        if (adjustedScore >= theirScore) {
          adjustedScore -= (adjustedScore - theirScore + 0.5);
          adjustmentCount++;
        }
      }
    });

    if (adjustmentCount > 0) {
      adjustedScore = Math.max(0, Math.min(10, adjustedScore));
    }

    return Math.round(adjustedScore * 10) / 10;
  };

  const handleScoreSubmit = () => {
    if (rawScore === null) return;

    const previousRatings = getReviewerPreviousRatings(currentReviewer.id);
    
    if (previousRatings.length > 0) {
      const comparisonSongs = selectComparisonSongs(rawScore, previousRatings);
      if (comparisonSongs.length > 0) {
        setShowComparisons(true);
        return;
      }
    }

    saveRating([], []);
  };

  const handleComparison = (comparisonSongId: string, isBetter: boolean) => {
    setComparisons(prev => [...prev, { songId: comparisonSongId, better: isBetter }]);
  };

  const saveRating = (betterThan: string[], worseThan: string[]) => {
    if (rawScore === null) return;

    const adjustedScore = calculateAdjustedScore(rawScore, betterThan, worseThan, allSongRatings);

    const newRating: SongRating = {
      songId: currentSong.id,
      reviewerId: currentReviewer.id,
      rawScore,
      betterThan,
      worseThan,
      adjustedScore,
    };

    const updatedRatings = [
      ...party.songRatings.filter(
        r => !(r.songId === currentSong.id && r.reviewerId === currentReviewer.id)
      ),
      newRating,
    ];

    const nextReviewerIndex = currentReviewerIndex + 1;
    const nextSongIndex = nextReviewerIndex >= reviewers.length ? currentSongIndex + 1 : currentSongIndex;
    const finalReviewerIndex = nextReviewerIndex >= reviewers.length ? 0 : nextReviewerIndex;

    const allSongsRated = nextSongIndex >= album.songs.length;

    const updatedParty: ListeningParty = {
      ...party,
      songRatings: updatedRatings,
      currentSongIndex: nextSongIndex,
      currentReviewerIndex: finalReviewerIndex,
      status: allSongsRated ? 'in-progress' : party.status,
    };

    onUpdate(updatedParty);

    setRawScore(null);
    setComparisons([]);
    setShowComparisons(false);

    if (allSongsRated) {
      setShowAlbumRating(true);
    } else {
      setCurrentSongIndex(nextSongIndex);
      setCurrentReviewerIndex(finalReviewerIndex);
    }
  };

  const handleComparisonComplete = () => {
    const betterThan = comparisons.filter(c => c.better).map(c => c.songId);
    const worseThan = comparisons.filter(c => !c.better).map(c => c.songId);
    saveRating(betterThan, worseThan);
  };

  const handleAlbumScoreSubmit = () => {
    if (albumScore === null) return;

    const existingAlbumRating = party.albumRatings.find(r => r.reviewerId === currentReviewer.id);
    
    const updatedAlbumRatings = existingAlbumRating
      ? party.albumRatings.map(r => 
          r.reviewerId === currentReviewer.id ? { ...r, wholeAlbumScore: albumScore } : r
        )
      : [...party.albumRatings, { reviewerId: currentReviewer.id, wholeAlbumScore: albumScore }];

    const allReviewersRated = updatedAlbumRatings.length === reviewers.length;

    const updatedParty: ListeningParty = {
      ...party,
      albumRatings: updatedAlbumRatings,
      status: allReviewersRated ? 'completed' : party.status,
    };

    onUpdate(updatedParty);
    setAlbumScore(null);
    setShowAlbumRating(false);

    if (allReviewersRated) {
      onExit();
    } else {
      const nextReviewerForAlbum = reviewers.findIndex(
        r => !updatedAlbumRatings.some(ar => ar.reviewerId === r.id)
      );
      if (nextReviewerForAlbum !== -1) {
        setCurrentReviewerIndex(nextReviewerForAlbum);
      }
    }
  };

  const previousRatings = getReviewerPreviousRatings(currentReviewer.id);
  const comparisonSongs = rawScore !== null ? selectComparisonSongs(rawScore, previousRatings) : [];
  const currentComparisonIndex = comparisons.length;
  const currentComparisonSong = comparisonSongs[currentComparisonIndex];

  const getSongTitle = (songId: string) => {
    return album.songs.find(s => s.id === songId)?.title || 'Unknown Song';
  };

  const calculateFinalScore = () => {
    const reviewerSongRatings = party.songRatings.filter(r => r.reviewerId === currentReviewer.id);
    const avgSongScore = reviewerSongRatings.reduce((sum, r) => sum + (r.adjustedScore ?? r.rawScore), 0) / reviewerSongRatings.length;
    
    const albumRating = party.albumRatings.find(r => r.reviewerId === currentReviewer.id);
    if (!albumRating) return null;
    
    return (avgSongScore * 0.5 + albumRating.wholeAlbumScore * 0.5).toFixed(1);
  };

  if (showAlbumRating) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 to-blue-50 p-8">
        <div className="max-w-2xl mx-auto">
          <div className="bg-white rounded-xl shadow-xl p-8">
            <h2 className="text-3xl font-bold text-gray-800 mb-6 text-center">
              Album Rating
            </h2>
            <div
              className="w-24 h-24 rounded-full mx-auto mb-4 flex items-center justify-center text-white text-2xl font-bold"
              style={{ backgroundColor: currentReviewer.color }}
            >
              {currentReviewer.name.charAt(0)}
            </div>
            <p className="text-xl text-center mb-6">
              {currentReviewer.name}, rate the entire album:
            </p>
            <p className="text-2xl font-bold text-center mb-8">
              {album.title} - {album.artist}
            </p>

            <div className="mb-6">
              <label className="block text-center text-lg font-semibold mb-4">
                Overall Album Score (0-10)
              </label>
              <input
                type="number"
                min="0"
                max="10"
                step="0.1"
                value={albumScore ?? ''}
                onChange={(e) => setAlbumScore(parseFloat(e.target.value))}
                className="w-full text-center text-4xl font-bold px-4 py-4 border-2 border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                placeholder="0.0"
              />
            </div>

            <button
              onClick={handleAlbumScoreSubmit}
              disabled={albumScore === null}
              className="w-full bg-purple-600 text-white px-6 py-4 rounded-lg hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-xl font-semibold"
            >
              Submit Album Rating
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (showComparisons && currentComparisonSong) {
    const comparisonSongTitle = getSongTitle(currentComparisonSong.songId);
    const comparisonScore = currentComparisonSong.adjustedScore ?? currentComparisonSong.rawScore;

    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 to-blue-50 p-8">
        <div className="max-w-2xl mx-auto">
          <div className="bg-white rounded-xl shadow-xl p-8">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 text-center">
              Comparison {currentComparisonIndex + 1} of {comparisonSongs.length}
            </h2>
            
            <div className="mb-8 text-center">
              <p className="text-lg mb-2">You just rated:</p>
              <p className="text-2xl font-bold text-purple-600 mb-1">{currentSong.title}</p>
              <p className="text-3xl font-bold text-gray-800">Score: {rawScore}</p>
            </div>

            <div className="mb-8 text-center">
              <p className="text-lg mb-2">Compare to:</p>
              <p className="text-2xl font-bold text-blue-600 mb-1">{comparisonSongTitle}</p>
              <p className="text-3xl font-bold text-gray-800">Score: {comparisonScore}</p>
            </div>

            <div className="text-center mb-6">
              <p className="text-xl font-semibold">
                Is "{currentSong.title}" better or worse than "{comparisonSongTitle}"?
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => {
                  handleComparison(currentComparisonSong.songId, true);
                  if (currentComparisonIndex + 1 >= comparisonSongs.length) {
                    setTimeout(handleComparisonComplete, 100);
                  }
                }}
                className="bg-green-600 text-white px-6 py-6 rounded-lg hover:bg-green-700 text-xl font-semibold"
              >
                Better
              </button>
              <button
                onClick={() => {
                  handleComparison(currentComparisonSong.songId, false);
                  if (currentComparisonIndex + 1 >= comparisonSongs.length) {
                    setTimeout(handleComparisonComplete, 100);
                  }
                }}
                className="bg-red-600 text-white px-6 py-6 rounded-lg hover:bg-red-700 text-xl font-semibold"
              >
                Worse
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 to-blue-50 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <button
            onClick={onExit}
            className="flex items-center gap-2 bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700"
          >
            <ArrowLeft size={20} />
            Exit Party
          </button>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800">{album.title}</h1>
            <p className="text-gray-600">{album.artist}</p>
          </div>
          <div className="w-32"></div>
        </div>

        <div className="bg-white rounded-xl shadow-xl p-8 mb-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-3xl font-bold text-gray-800">
                {currentSong.trackNumber}. {currentSong.title}
              </h2>
              <p className="text-gray-600 mt-2">
                Song {currentSongIndex + 1} of {album.songs.length}
              </p>
            </div>
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl font-bold"
              style={{ backgroundColor: currentReviewer.color }}
            >
              {currentReviewer.name.charAt(0)}
            </div>
          </div>

          <div className="mb-6">
            <p className="text-xl text-center mb-4">
              {currentReviewer.name}, rate this song:
            </p>
            <input
              type="number"
              min="0"
              max="10"
              step="0.1"
              value={rawScore ?? ''}
              onChange={(e) => setRawScore(parseFloat(e.target.value))}
              className="w-full text-center text-5xl font-bold px-4 py-6 border-2 border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              placeholder="0.0"
            />
          </div>

          <button
            onClick={handleScoreSubmit}
            disabled={rawScore === null}
            className="w-full bg-purple-600 text-white px-6 py-4 rounded-lg hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-xl font-semibold flex items-center justify-center gap-2"
          >
            {currentReviewerIndex === reviewers.length - 1 && currentSongIndex === album.songs.length - 1 ? (
              <>
                <CheckCircle size={24} />
                Complete Song Ratings
              </>
            ) : (
              <>
                <ArrowRight size={24} />
                Next
              </>
            )}
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-xl p-6">
          <h3 className="text-xl font-bold mb-4">Progress</h3>
          <div className="space-y-2">
            {album.songs.map((song, idx) => {
              const songRatings = party.songRatings.filter(r => r.songId === song.id);
              const completed = songRatings.length === reviewers.length;
              
              return (
                <div
                  key={song.id}
                  className={`p-3 rounded-lg ${
                    idx === currentSongIndex ? 'bg-purple-100 border-2 border-purple-500' : 'bg-gray-50'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-semibold">
                      {song.trackNumber}. {song.title}
                    </span>
                    <div className="flex items-center gap-2">
                      {completed && <CheckCircle size={20} className="text-green-600" />}
                      <span className="text-sm text-gray-600">
                        {songRatings.length}/{reviewers.length}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
