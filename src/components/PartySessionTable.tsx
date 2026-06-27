import { useState, useRef, useEffect, useCallback } from 'react';
import { Album, Reviewer, ListeningParty, SongRating, AlbumRating } from '../types';
import { ArrowLeft, Save, CheckCircle, ArrowLeftRight } from 'lucide-react';

interface Props {
  party: ListeningParty;
  album: Album;
  reviewers: Reviewer[];
  allAlbums: Album[];
  allParties: ListeningParty[];
  onUpdate: (party: ListeningParty) => void;
  onExit: () => void;
}

export default function PartySessionTable({ party, album, reviewers, allAlbums, allParties, onUpdate, onExit }: Props) {
  const [editingCell, setEditingCell] = useState<{ songId: string; reviewerId: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const [comparingCell, setComparingCell] = useState<{ songId: string; reviewerId: string } | null>(null);
  const [comparisonIndex, setComparisonIndex] = useState(0);
  const [comparisons, setComparisons] = useState<{ songId: string; better: boolean }[]>([]);
  const [skippedSongIds, setSkippedSongIds] = useState<string[]>([]);
  const [currentAdjustedEstimate, setCurrentAdjustedEstimate] = useState<number | null>(null);
  const [comparisonOptionsCell, setComparisonOptionsCell] = useState<{ songId: string; reviewerId: string } | null>(null);
  const [albumRatings, setAlbumRatings] = useState<{ [reviewerId: string]: string }>(() => {
    const initial: { [reviewerId: string]: string } = {};
    party.albumRatings.forEach(ar => {
      initial[ar.reviewerId] = ar.wholeAlbumScore.toString();
    });
    return initial;
  });

  const getRating = (songId: string, reviewerId: string): SongRating | undefined => {
    const rating = party.songRatings.find(r => r.songId === songId && r.reviewerId === reviewerId);
    if (rating && rating.adjustedScore !== undefined) {
      console.log('getRating found adjusted score:', { songId, reviewerId, rawScore: rating.rawScore, adjustedScore: rating.adjustedScore });
    }
    return rating;
  };

  useEffect(() => {
    const ratingsWithAdjusted = party.songRatings.filter(r => r.adjustedScore !== undefined);
    console.log('Party updated, ratings with adjusted scores:', ratingsWithAdjusted.length, ratingsWithAdjusted);
  }, [party]);

  const getReviewerPreviousRatings = (reviewerId: string, excludeSongId: string): SongRating[] => {
    // Collect all ratings from all parties for this reviewer
    const allRatings: SongRating[] = [];
    allParties.forEach(p => {
      p.songRatings.forEach(r => {
        if (r.reviewerId === reviewerId && r.songId !== excludeSongId) {
          allRatings.push(r);
        }
      });
    });
    return allRatings;
  };

  const selectComparisonSongs = (
    targetScore: number,
    previousRatings: SongRating[],
    currentAlbumId: string,
    excludeSongIds: string[] = [],
    allRatingsForRecency: SongRating[] = [],
    betterThan: string[] = [],
    worseThan: string[] = [],
    reviewerId: string = ''
  ): SongRating[] => {
    if (previousRatings.length === 0) return [];
    
    // Helper to find a rating across all parties
    const findRating = (songId: string): SongRating | undefined => {
      // First try current party
      let rating = party.songRatings.find(r => r.songId === songId && r.reviewerId === reviewerId);
      if (rating) return rating;
      
      // Then search all other parties
      for (const p of allParties) {
        rating = p.songRatings.find(r => r.songId === songId && r.reviewerId === reviewerId);
        if (rating) return rating;
      }
      return undefined;
    };
    
    // Calculate constraint boundaries from existing comparisons (bisection bounds)
    // Start with tighter bounds based on raw score ± 3
    let lowerBound = Math.max(0, targetScore - 3);
    let upperBound = Math.min(10, targetScore + 3);
    
    betterThan.forEach(songId => {
      const rating = findRating(songId);
      if (rating) {
        const theirScore = rating.adjustedScore ?? rating.rawScore;
        lowerBound = Math.max(lowerBound, theirScore);
      }
    });
    
    worseThan.forEach(songId => {
      const rating = findRating(songId);
      if (rating) {
        const theirScore = rating.adjustedScore ?? rating.rawScore;
        upperBound = Math.min(upperBound, theirScore);
      }
    });
    
    // Helper to find which album a song belongs to
    const getSongAlbumId = (songId: string): string | null => {
      for (const p of allParties) {
        const songRating = p.songRatings.find(r => r.songId === songId);
        if (songRating) return p.albumId;
      }
      return null;
    };
    
    // Filter out excluded songs AND songs outside our bisection range
    const availableRatings = previousRatings.filter(r => {
      if (excludeSongIds.includes(r.songId)) return false;
      
      const score = r.adjustedScore ?? r.rawScore;
      // Only include songs within our current bisection range
      if (lowerBound > 0 && score <= lowerBound) return false;
      if (upperBound < 10 && score >= upperBound) return false;
      
      return true;
    });
    
    // Separate into same-album and different-album songs
    const differentAlbumRatings = availableRatings.filter(r => {
      const albumId = getSongAlbumId(r.songId);
      return albumId !== currentAlbumId;
    });
    
    const sameAlbumRatings = availableRatings.filter(r => {
      const albumId = getSongAlbumId(r.songId);
      return albumId === currentAlbumId;
    });
    
    // Prefer different-album songs, but fall back to same-album if no other options
    const ratingsToUse = differentAlbumRatings.length > 0 ? differentAlbumRatings : sameAlbumRatings;
    
    // If no songs in range, we're done with comparisons
    if (ratingsToUse.length === 0) return [];

    // Calculate recency for tiebreaking
    const ratingRecencyMap = new Map<string, number>();
    allRatingsForRecency.forEach((r, index) => {
      const key = `${r.songId}-${r.reviewerId}`;
      if (!ratingRecencyMap.has(key)) {
        ratingRecencyMap.set(key, allRatingsForRecency.length - index - 1);
      }
    });

    // Bisection search: find the song closest to our target
    // For first comparison, use raw score
    // For subsequent comparisons, use 1/3 or 2/3 of range (whichever is closer to raw rating)
    let targetForComparison: number;
    if (comparisons.length === 0) {
      targetForComparison = targetScore;
    } else {
      const oneThird = lowerBound + (upperBound - lowerBound) / 3;
      const twoThirds = lowerBound + 2 * (upperBound - lowerBound) / 3;
      
      // Choose 1/3 or 2/3 based on which is closer to raw rating
      const distanceToOneThird = Math.abs(targetScore - oneThird);
      const distanceToTwoThirds = Math.abs(targetScore - twoThirds);
      
      targetForComparison = distanceToOneThird < distanceToTwoThirds ? oneThird : twoThirds;
    }

    const scoredRatings = ratingsToUse.map(rating => {
      const scoreToUse = rating.adjustedScore ?? rating.rawScore;
      const distance = Math.abs(scoreToUse - targetForComparison);
      
      // Tiebreaker: prefer more recent ratings
      const recencyIndex = ratingRecencyMap.get(`${rating.songId}-${rating.reviewerId}`) || 999;
      
      return { 
        rating, 
        distance,
        recencyIndex,
        actualScore: scoreToUse 
      };
    });

    // Sort by distance first, then by recency for tiebreaking
    scoredRatings.sort((a, b) => {
      if (Math.abs(a.distance - b.distance) < 0.01) {
        return a.recencyIndex - b.recencyIndex; // Lower recency index = more recent
      }
      return a.distance - b.distance;
    });
    
    // Return only the single best match for bisection search
    return scoredRatings.length > 0 ? [scoredRatings[0].rating] : [];
  };


  const handleCellClick = (songId: string, reviewerId: string) => {
    const rating = getRating(songId, reviewerId);
    setEditingCell({ songId, reviewerId });
    setEditValue(rating?.rawScore.toString() || '');
  };

  const handleAdjustedScoreClick = (songId: string, reviewerId: string) => {
    const rating = getRating(songId, reviewerId);
    if (!rating) return;

    const hasComparisons = rating.betterThan.length > 0 || rating.worseThan.length > 0;
    
    if (hasComparisons) {
      // Show options modal
      setComparisonOptionsCell({ songId, reviewerId });
    } else {
      // Start comparison flow directly
      startComparisonFlow(songId, reviewerId);
    }
  };

  const startComparisonFlow = (songId: string, reviewerId: string, overwrite: boolean = false) => {
    const rating = getRating(songId, reviewerId);
    if (!rating) return;

    const previousRatings = getReviewerPreviousRatings(reviewerId, songId);
    
    if (previousRatings.length === 0) {
      // No previous ratings, just use raw score as adjusted
      const updatedRating: SongRating = {
        ...rating,
        adjustedScore: rating.rawScore,
      };
      
      const updatedRatings = party.songRatings.map(r => 
        r.songId === songId && r.reviewerId === reviewerId ? updatedRating : r
      );
      
      onUpdate({ ...party, songRatings: updatedRatings });
      return;
    }

    // If overwriting, clear existing comparisons
    if (overwrite) {
      const clearedRating: SongRating = {
        ...rating,
        betterThan: [],
        worseThan: [],
      };
      const updatedRatings = party.songRatings.map(r => 
        r.songId === songId && r.reviewerId === reviewerId ? clearedRating : r
      );
      onUpdate({ ...party, songRatings: updatedRatings });
    }

    setComparingCell({ songId, reviewerId });
    setComparisonIndex(0);
    setComparisons(overwrite ? [] : []);
    setSkippedSongIds([]);
    setCurrentAdjustedEstimate(rating.rawScore);
    setComparisonOptionsCell(null);
  };

  const handleComparisonAnswer = (better: boolean) => {
    if (!comparingCell) return;
    
    const rating = getRating(comparingCell.songId, comparingCell.reviewerId);
    if (!rating) return;

    const currentComparison = (() => {
      const previousRatings = getReviewerPreviousRatings(comparingCell.reviewerId, comparingCell.songId);
      const currentAlbumId = party.albumId;
      
      // Calculate current constraints from existing comparisons
      const betterThan = comparisons.filter(c => c.better).map(c => c.songId);
      const worseThan = comparisons.filter(c => !c.better).map(c => c.songId);
      
      const comparisonSongs = selectComparisonSongs(
        currentAdjustedEstimate ?? rating.rawScore,
        previousRatings,
        currentAlbumId,
        skippedSongIds,
        party.songRatings,
        betterThan,
        worseThan,
        comparingCell.reviewerId
      );
      
      return comparisonSongs[comparisonIndex];
    })();
    
    const newComparisons = [...comparisons, { songId: currentComparison.songId, better }];
    setComparisons(newComparisons);

    // Add this song to skipped list so we never compare to it again
    const newSkippedSongIds = [...skippedSongIds, currentComparison.songId];
    setSkippedSongIds(newSkippedSongIds);

    // Check if we've hit the max comparison limit (3) or if there are more songs to compare
    const previousRatings = getReviewerPreviousRatings(comparingCell.reviewerId, comparingCell.songId);
    const betterThan = newComparisons.filter(c => c.better).map(c => c.songId);
    const worseThan = newComparisons.filter(c => !c.better).map(c => c.songId);
    
    // Exit if we've done 3 comparisons
    if (newComparisons.length >= 3) {
      console.log('=== SAVING COMPARISONS ===');
      console.log('Song:', comparingCell.songId.slice(0, 8), 'Reviewer:', comparingCell.reviewerId.slice(0, 8));
      console.log('Raw score:', rating.rawScore);
      console.log('Comparisons made:', newComparisons);
      console.log('betterThan:', betterThan.map(id => id.slice(0, 8)));
      console.log('worseThan:', worseThan.map(id => id.slice(0, 8)));
      
      const updatedRating: SongRating = {
        ...rating,
        betterThan,
        worseThan,
      };

      const updatedRatings = party.songRatings.map(r => 
        r.songId === comparingCell.songId && r.reviewerId === comparingCell.reviewerId ? updatedRating : r
      );

      console.log('Updated rating:', updatedRating);
      onUpdate({ ...party, songRatings: updatedRatings });
      setComparingCell(null);
      setComparisonIndex(0);
      setComparisons([]);
      setSkippedSongIds([]);
      setCurrentAdjustedEstimate(null);
      return;
    }
    
    const nextComparisonSongs = selectComparisonSongs(
      currentAdjustedEstimate ?? rating.rawScore,
      previousRatings,
      party.albumId,
      newSkippedSongIds,
      party.songRatings,
      betterThan,
      worseThan,
      comparingCell.reviewerId
    );

    // If no more songs in range, we're done with bisection
    if (nextComparisonSongs.length === 0) {
      // Save edges and exit comparison mode
      const updatedRating: SongRating = {
        ...rating,
        betterThan,
        worseThan,
      };

      const updatedRatings = party.songRatings.map(r => 
        r.songId === comparingCell.songId && r.reviewerId === comparingCell.reviewerId ? updatedRating : r
      );

      onUpdate({ ...party, songRatings: updatedRatings });
      setComparingCell(null);
      setComparisonIndex(0);
      setComparisons([]);
      setSkippedSongIds([]);
      setCurrentAdjustedEstimate(null);
    }
    // Note: We don't increment comparisonIndex because selectComparisonSongs
    // always returns a single song at index 0 for bisection search
  };

  const handleSkipComparison = () => {
    if (!comparingCell) return;
    
    const rating = getRating(comparingCell.songId, comparingCell.reviewerId);
    if (!rating) return;

    const previousRatings = getReviewerPreviousRatings(comparingCell.reviewerId, comparingCell.songId);
    const currentAlbumId = party.albumId;
    
    // Get current comparison songs with current skipped list
    const comparisonSongs = selectComparisonSongs(
      currentAdjustedEstimate ?? rating.rawScore,
      previousRatings,
      currentAlbumId,
      skippedSongIds,
      party.songRatings
    );
    
    if (comparisonSongs.length > 0) {
      const currentComparison = comparisonSongs[comparisonIndex];
      // Add current song to skipped list
      const newSkippedSongIds = [...skippedSongIds, currentComparison.songId];
      setSkippedSongIds(newSkippedSongIds);
      
      // Get next comparison with updated skipped list
      const betterThan = comparisons.filter(c => c.better).map(c => c.songId);
      const worseThan = comparisons.filter(c => !c.better).map(c => c.songId);
      
      const nextComparisonSongs = selectComparisonSongs(
        currentAdjustedEstimate ?? rating.rawScore,
        previousRatings,
        currentAlbumId,
        newSkippedSongIds,
        party.songRatings,
        betterThan,
        worseThan,
        comparingCell.reviewerId
      );
      
      // If no more songs to compare, exit comparison mode
      if (nextComparisonSongs.length === 0) {
        const updatedRating: SongRating = {
          ...rating,
          betterThan,
          worseThan,
        };

        const updatedRatings = party.songRatings.map(r => 
          r.songId === comparingCell.songId && r.reviewerId === comparingCell.reviewerId ? updatedRating : r
        );

        onUpdate({ ...party, songRatings: updatedRatings });
        setComparingCell(null);
        setComparisonIndex(0);
        setComparisons([]);
        setSkippedSongIds([]);
        setCurrentAdjustedEstimate(null);
      }
      // Otherwise the component will re-render with the new skippedSongIds and show next comparison
    }
  };

  const handleSaveRating = useCallback(() => {
    if (!editingCell || editValue === '') return;
    
    const score = parseFloat(editValue);
    if (isNaN(score) || score < 0 || score > 10) {
      alert('Please enter a valid score between 0 and 10');
      setEditingCell(null);
      setEditValue('');
      return;
    }

    const newRating: SongRating = {
      songId: editingCell.songId,
      reviewerId: editingCell.reviewerId,
      rawScore: score,
      betterThan: [],
      worseThan: [],
      adjustedScore: score,
    };

    const updatedRatings = [
      ...party.songRatings.filter(
        r => !(r.songId === editingCell.songId && r.reviewerId === editingCell.reviewerId)
      ),
      newRating,
    ];

    const updatedParty: ListeningParty = {
      ...party,
      songRatings: updatedRatings,
    };

    console.log('Saving rating:', newRating);
    console.log('Updated party:', updatedParty);
    onUpdate(updatedParty);
    setEditingCell(null);
    setEditValue('');
  }, [editingCell, editValue, party, onUpdate]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (inputRef.current && !inputRef.current.contains(event.target as Node)) {
        if (editingCell && editValue) {
          handleSaveRating();
        } else {
          setEditingCell(null);
          setEditValue('');
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [editingCell, editValue, handleSaveRating]);

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveRating();
      
      // Move to cell below
      if (editingCell) {
        const currentSongIndex = album.songs.findIndex(s => s.id === editingCell.songId);
        const nextSongIndex = currentSongIndex + 1;
        
        if (nextSongIndex < album.songs.length) {
          const nextSong = album.songs[nextSongIndex];
          setTimeout(() => {
            handleCellClick(nextSong.id, editingCell.reviewerId);
          }, 50);
        }
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      handleSaveRating();
      
      // Move to cell to the right
      if (editingCell) {
        const currentReviewerIndex = reviewers.findIndex(r => r.id === editingCell.reviewerId);
        const nextReviewerIndex = currentReviewerIndex + 1;
        
        if (nextReviewerIndex < reviewers.length) {
          const nextReviewer = reviewers[nextReviewerIndex];
          setTimeout(() => {
            handleCellClick(editingCell.songId, nextReviewer.id);
          }, 50);
        } else {
          // Wrap to first reviewer, next song
          const currentSongIndex = album.songs.findIndex(s => s.id === editingCell.songId);
          const nextSongIndex = currentSongIndex + 1;
          
          if (nextSongIndex < album.songs.length) {
            const nextSong = album.songs[nextSongIndex];
            const firstReviewer = reviewers[0];
            setTimeout(() => {
              handleCellClick(nextSong.id, firstReviewer.id);
            }, 50);
          }
        }
      }
    } else if (e.key === 'Escape') {
      setEditingCell(null);
      setEditValue('');
    }
  };

  const handleAlbumRatingChange = (reviewerId: string, value: string) => {
    setAlbumRatings(prev => ({ ...prev, [reviewerId]: value }));
  };

  const handleSaveAlbumRating = (reviewerId: string) => {
    const score = parseFloat(albumRatings[reviewerId]);
    if (isNaN(score) || score < 0 || score > 10) {
      alert('Please enter a valid score between 0 and 10');
      return;
    }

    const updatedAlbumRatings = [
      ...party.albumRatings.filter(r => r.reviewerId !== reviewerId),
      { reviewerId, wholeAlbumScore: score },
    ];

    const allReviewersRated = updatedAlbumRatings.length === reviewers.length;

    const updatedParty: ListeningParty = {
      ...party,
      albumRatings: updatedAlbumRatings,
      status: allReviewersRated ? 'completed' : party.status,
    };

    onUpdate(updatedParty);
  };

  const calculateFinalScore = (reviewerId: string): string | null => {
    const reviewerSongRatings = party.songRatings.filter(r => r.reviewerId === reviewerId);
    if (reviewerSongRatings.length === 0) return null;
    
    const avgSongScore = reviewerSongRatings.reduce((sum, r) => sum + (r.adjustedScore ?? r.rawScore), 0) / reviewerSongRatings.length;
    
    const albumRating = party.albumRatings.find(r => r.reviewerId === reviewerId);
    if (!albumRating) return null;
    
    return (avgSongScore * 0.5 + albumRating.wholeAlbumScore * 0.5).toFixed(1);
  };

  const allSongsRated = album.songs.every(song => 
    reviewers.every(reviewer => getRating(song.id, reviewer.id))
  );

  const getComparisonSongs = () => {
    if (!comparingCell) return [];
    const rating = getRating(comparingCell.songId, comparingCell.reviewerId);
    if (!rating) return [];
    const previousRatings = getReviewerPreviousRatings(comparingCell.reviewerId, comparingCell.songId);
    const currentAlbumId = party.albumId;
    
    // Calculate current constraints from existing comparisons
    const betterThan = comparisons.filter(c => c.better).map(c => c.songId);
    const worseThan = comparisons.filter(c => !c.better).map(c => c.songId);
    
    return selectComparisonSongs(
      currentAdjustedEstimate ?? rating.rawScore,
      previousRatings,
      currentAlbumId,
      skippedSongIds,
      party.songRatings,
      betterThan,
      worseThan,
      comparingCell.reviewerId
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 to-blue-50 p-8">
      {/* Comparison Options Modal */}
      {comparisonOptionsCell && (() => {
        const rating = getRating(comparisonOptionsCell.songId, comparisonOptionsCell.reviewerId);
        const currentSong = album.songs.find(s => s.id === comparisonOptionsCell.songId);
        const reviewer = reviewers.find(r => r.id === comparisonOptionsCell.reviewerId);
        
        if (!rating || !currentSong || !reviewer) return null;
        
        // Get comparison song details
        const getComparisonSongDetails = (songId: string) => {
          for (const p of allParties) {
            const foundAlbum = allAlbums.find(a => a.id === p.albumId);
            if (foundAlbum) {
              const foundSong = foundAlbum.songs.find(s => s.id === songId);
              if (foundSong) {
                return { song: foundSong, album: foundAlbum };
              }
            }
          }
          return null;
        };
        
        return (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-y-auto">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-2xl font-bold text-gray-800">Manage Comparisons</h2>
                <p className="text-gray-600 mt-1">
                  {currentSong.title} - {reviewer.name}
                </p>
              </div>
              
              <div className="p-6">
                <h3 className="font-semibold text-lg mb-3">Existing Comparisons</h3>
                
                {rating.betterThan.length > 0 && (
                  <div className="mb-4">
                    <p className="text-sm font-semibold text-green-700 mb-2">Better than:</p>
                    <ul className="space-y-1">
                      {rating.betterThan.map(songId => {
                        const details = getComparisonSongDetails(songId);
                        return details ? (
                          <li key={songId} className="text-sm text-gray-700 pl-4">
                            • {details.song.title} ({details.album.title})
                          </li>
                        ) : null;
                      })}
                    </ul>
                  </div>
                )}
                
                {rating.worseThan.length > 0 && (
                  <div className="mb-4">
                    <p className="text-sm font-semibold text-red-700 mb-2">Worse than:</p>
                    <ul className="space-y-1">
                      {rating.worseThan.map(songId => {
                        const details = getComparisonSongDetails(songId);
                        return details ? (
                          <li key={songId} className="text-sm text-gray-700 pl-4">
                            • {details.song.title} ({details.album.title})
                          </li>
                        ) : null;
                      })}
                    </ul>
                  </div>
                )}
                
                <div className="flex gap-3 mt-6">
                  <button
                    onClick={() => startComparisonFlow(comparisonOptionsCell.songId, comparisonOptionsCell.reviewerId, true)}
                    className="flex-1 bg-red-600 text-white px-4 py-3 rounded-lg hover:bg-red-700 font-semibold"
                  >
                    Overwrite Comparisons
                  </button>
                  <button
                    onClick={() => startComparisonFlow(comparisonOptionsCell.songId, comparisonOptionsCell.reviewerId, false)}
                    className="flex-1 bg-green-600 text-white px-4 py-3 rounded-lg hover:bg-green-700 font-semibold"
                  >
                    Add More Comparisons
                  </button>
                </div>
                
                <button
                  onClick={() => setComparisonOptionsCell(null)}
                  className="w-full mt-3 bg-gray-200 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      
      {/* Comparison Modal */}
      {comparingCell && (() => {
        const rating = getRating(comparingCell.songId, comparingCell.reviewerId);
        const currentSong = album.songs.find(s => s.id === comparingCell.songId);
        const reviewer = reviewers.find(r => r.id === comparingCell.reviewerId);
        const comparisonSongs = getComparisonSongs();
        const currentComparisonRating = comparisonSongs[comparisonIndex];
        // Find the song and its album info (might be from a different album)
        let currentComparisonSong = album.songs.find(s => s.id === currentComparisonRating?.songId);
        let comparisonAlbum = album;
        let comparisonArtist = album.artist;
        
        if (!currentComparisonSong && currentComparisonRating) {
          // Song is from a different album - search all parties and albums
          for (const p of allParties) {
            const foundAlbum = allAlbums.find(a => a.id === p.albumId);
            if (foundAlbum) {
              const foundSong = foundAlbum.songs.find(s => s.id === currentComparisonRating.songId);
              if (foundSong) {
                currentComparisonSong = foundSong;
                comparisonAlbum = foundAlbum;
                comparisonArtist = foundAlbum.artist;
                break;
              }
            }
          }
        }

        return (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl shadow-2xl p-8 max-w-2xl w-full mx-4">
              <h2 className="text-2xl font-bold mb-4" style={{ color: reviewer?.color }}>
                Comparing for {reviewer?.name}
              </h2>
              <div className="mb-6">
                <p className="text-lg mb-2">
                  <span className="font-semibold">Current Song:</span> {currentSong?.title}
                </p>
                <p className="text-gray-600">
                  Your raw score: <span className="font-bold text-purple-600">{rating?.rawScore.toFixed(1)}</span>
                </p>
              </div>

              {currentComparisonRating && (
                <div className="bg-gray-50 rounded-lg p-6 mb-6">
                  <p className="text-xl font-semibold mb-4">
                    Comparison {comparisons.length + 1}
                  </p>
                  <p className="text-lg mb-4">
                    Is <span className="font-bold text-purple-600">{currentSong?.title}</span> better than{' '}
                    <span className="font-bold text-blue-600">{currentComparisonSong?.title || 'this song'}</span>?
                  </p>
                  <div className={`rounded-lg p-4 mb-6 border-2 ${
                    comparisonAlbum.id !== album.id ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200'
                  }`}>
                    <p className="text-base font-bold text-gray-800 mb-2">
                      {currentComparisonSong?.title || 'Comparison Song'}
                    </p>
                    <div className="flex items-center gap-2 mb-3">
                      <p className="text-sm text-gray-600">
                        <span className="font-semibold">{comparisonArtist}</span>
                      </p>
                      <span className="text-gray-400">•</span>
                      <p className="text-sm text-gray-600 italic">
                        {comparisonAlbum.title}
                      </p>
                      {comparisonAlbum.id !== album.id && (
                        <span className="ml-2 bg-blue-600 text-white text-xs px-2 py-0.5 rounded-full font-semibold">
                          Different Album
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-700">
                      Score: <span className="font-bold text-lg text-purple-600">{(currentComparisonRating.adjustedScore ?? currentComparisonRating.rawScore).toFixed(1)}</span>
                    </p>
                  </div>
                  <div className="flex gap-3 mb-3">
                    <button
                      onClick={() => handleComparisonAnswer(true)}
                      className="flex-1 bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 font-semibold text-lg"
                    >
                      Yes, Better
                    </button>
                    <button
                      onClick={() => handleComparisonAnswer(false)}
                      className="flex-1 bg-red-600 text-white px-6 py-3 rounded-lg hover:bg-red-700 font-semibold text-lg"
                    >
                      No, Worse
                    </button>
                  </div>
                  <button
                    onClick={handleSkipComparison}
                    className="w-full bg-gray-300 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-400 text-sm"
                  >
                    Skip (pick different song)
                  </button>
                </div>
              )}

              <button
                onClick={() => {
                  setComparingCell(null);
                  setComparisonIndex(0);
                  setComparisons([]);
                  setSkippedSongIds([]);
                  setCurrentAdjustedEstimate(null);
                }}
                className="text-gray-600 hover:text-gray-800 underline"
              >
                Cancel Comparisons
              </button>
            </div>
          </div>
        );
      })()}


      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <button
            onClick={onExit}
            className="flex items-center gap-2 bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700"
          >
            <ArrowLeft size={20} />
            Exit Party
          </button>
          <div className="text-center">
            <h1 className="text-3xl font-bold text-gray-800">{album.title}</h1>
            <p className="text-gray-600">{album.artist}</p>
          </div>
          <div className="w-32"></div>
        </div>

        <div className="bg-white rounded-xl shadow-xl p-6 mb-6">
          <table className="w-full">
            <thead>
              <tr className="border-b-2 border-gray-300">
                <th className="p-3 text-left text-gray-700 font-semibold">#</th>
                <th className="p-3 text-left text-gray-700 font-semibold">Song</th>
                {reviewers.map(reviewer => (
                  <th key={`${reviewer.id}-combined`} className="p-3 text-center text-gray-700 font-semibold">
                    {reviewer.name}
                    <br />
                    <span className="text-xs font-normal text-gray-500">
                      <span className="text-blue-600">Raw</span> / <span className="text-green-600">Adjusted</span>
                    </span>
                  </th>
                ))}
                <th className="p-3 text-center text-gray-700 font-semibold">
                  Avg
                  <br />
                  <span className="text-xs font-normal text-gray-500">Score</span>
                </th>
              </tr>
            </thead>
            <tbody>
                {album.songs.map((song) => (
                  <tr key={song.id} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="p-3 text-gray-600 font-semibold">{song.trackNumber}</td>
                    <td className="p-3 text-gray-800">{song.title}</td>
                    {reviewers.map(reviewer => {
                      const rating = getRating(song.id, reviewer.id);
                      const isEditing = editingCell?.songId === song.id && editingCell?.reviewerId === reviewer.id;
                      
                      const hasComparisons = rating && (rating.betterThan.length > 0 || rating.worseThan.length > 0);
                      const hasCalculatedAdjusted = rating && rating.adjustedScore !== undefined && hasComparisons;
                      
                      return (
                        <td key={`${reviewer.id}-combined`} className="px-1 py-0">
                          {isEditing ? (
                            <div className="flex items-center justify-start gap-2 px-3 py-2">
                              <input
                                ref={inputRef}
                                type="number"
                                min="0"
                                max="10"
                                step="0.1"
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onKeyDown={handleKeyPress}
                                autoFocus
                                className="w-16 px-2 py-1 border border-purple-300 rounded text-center focus:ring-2 focus:ring-purple-500"
                              />
                            </div>
                          ) : (
                            <div className="flex h-full rounded-lg overflow-hidden">
                              {/* Blue Raw Score Side */}
                              <button
                                onClick={() => handleCellClick(song.id, reviewer.id)}
                                className={`flex-1 px-3 py-2 font-semibold transition-colors border-r border-gray-300 ${
                                  rating
                                    ? 'bg-blue-100 text-blue-800 hover:bg-blue-200'
                                    : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                                }`}
                                title="Click to edit raw score"
                              >
                                {rating ? rating.rawScore.toFixed(1) : '-'}
                              </button>
                              
                              {/* Green Adjusted Score Side */}
                              <button
                                onClick={() => rating && handleAdjustedScoreClick(song.id, reviewer.id)}
                                className={`flex-1 px-3 py-2 font-semibold transition-colors ${
                                  hasCalculatedAdjusted
                                    ? 'bg-green-100 text-green-800 hover:bg-green-200'
                                    : rating
                                    ? 'bg-green-50 text-green-600 hover:bg-green-100'
                                    : 'bg-gray-50 text-gray-300'
                                }`}
                                title={
                                  hasCalculatedAdjusted
                                    ? 'Adjusted score - click to manage comparisons'
                                    : rating
                                    ? 'Click to add comparisons'
                                    : 'No rating yet'
                                }
                                disabled={!rating}
                              >
                                {hasCalculatedAdjusted ? (
                                  rating.adjustedScore!.toFixed(1)
                                ) : rating ? (
                                  <ArrowLeftRight size={14} className="mx-auto" />
                                ) : (
                                  '-'
                                )}
                              </button>
                            </div>
                          )}
                        </td>
                      );
                    })}
                    <td className="p-3 text-center bg-gray-50">
                      {(() => {
                        const songRatings = reviewers
                          .map(r => getRating(song.id, r.id))
                          .filter((r): r is SongRating => r !== undefined);
                        
                        if (songRatings.length === 0) {
                          return <span className="text-gray-400">-</span>;
                        }
                        
                        const adjustedScores = songRatings.map(r => r.adjustedScore ?? r.rawScore);
                        const average = adjustedScores.reduce((sum, score) => sum + score, 0) / adjustedScores.length;
                        
                        return (
                          <span className="font-bold text-gray-800">
                            {average.toFixed(1)}
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        {allSongsRated && (
          <div className="bg-white rounded-xl shadow-xl p-6 mb-6">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">Album Ratings</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {reviewers.map(reviewer => {
                const hasAlbumRating = party.albumRatings.some(r => r.reviewerId === reviewer.id);
                const finalScore = calculateFinalScore(reviewer.id);
                
                return (
                  <div key={reviewer.id} className="border-2 rounded-lg p-4" style={{ borderColor: reviewer.color }}>
                    <div className="flex items-center gap-3 mb-3">
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold"
                        style={{ backgroundColor: reviewer.color }}
                      >
                        {reviewer.name.charAt(0)}
                      </div>
                      <h3 className="font-bold text-lg">{reviewer.name}</h3>
                    </div>
                    
                    <div className="mb-3">
                      <label className="block text-sm font-semibold mb-2">Overall Album Score</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min="0"
                          max="10"
                          step="0.1"
                          value={albumRatings[reviewer.id] || ''}
                          onChange={(e) => handleAlbumRatingChange(reviewer.id, e.target.value)}
                          onKeyPress={(e) => e.key === 'Enter' && handleSaveAlbumRating(reviewer.id)}
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                          placeholder="0.0"
                        />
                        <button
                          onClick={() => handleSaveAlbumRating(reviewer.id)}
                          className="bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700"
                        >
                          <Save size={18} />
                        </button>
                      </div>
                    </div>

                    {finalScore && (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-center">
                        <p className="text-sm text-green-700 font-semibold">Final Score</p>
                        <p className="text-3xl font-bold text-green-800">{finalScore}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {party.status === 'completed' && (
          <div className="bg-green-100 border-2 border-green-500 rounded-xl p-6 text-center">
            <CheckCircle size={48} className="text-green-600 mx-auto mb-3" />
            <h2 className="text-2xl font-bold text-green-800">Listening Party Complete!</h2>
            <p className="text-green-700 mt-2">All reviewers have submitted their ratings.</p>
          </div>
        )}
      </div>
    </div>
  );
}
