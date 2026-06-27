import { SongRating, ListeningParty } from '../types';

interface ScoreNode {
  songId: string;
  reviewerId: string;
  score: number;
}

interface ComparisonEdge {
  betterSongId: string;
  worseSongId: string;
  reviewerId: string;
}

export function calculateAdjustedScoresGlobally(
  allParties: ListeningParty[],
  maxIterations: number = 1000,
  convergenceThreshold: number = 0.001,
  adjustmentIncrement: number = 0.05
): ListeningParty[] {
  console.log('=== GLOBAL MONTE CARLO CALCULATION ===');
  console.log(`Processing ${allParties.length} parties`);

  // Get all unique reviewers across all parties
  const allReviewerIds = new Set<string>();
  allParties.forEach(party => {
    party.reviewerIds.forEach(id => allReviewerIds.add(id));
  });

  console.log(`Found ${allReviewerIds.size} unique reviewers`);

  // For each reviewer, build a complete graph of all their ratings across all parties
  allReviewerIds.forEach(reviewerId => {
    console.log(`\n--- Processing reviewer ${reviewerId.slice(0, 8)} ---`);
    
    // Create nodes for ALL songs this reviewer has rated across ALL parties
    const nodes: Map<string, ScoreNode> = new Map();
    
    allParties.forEach(party => {
      party.songRatings
        .filter(r => r.reviewerId === reviewerId)
        .forEach(rating => {
          nodes.set(rating.songId, {
            songId: rating.songId,
            reviewerId: rating.reviewerId,
            score: rating.rawScore,
          });
        });
    });
    
    console.log(`  Created ${nodes.size} nodes (songs rated by this reviewer)`);

    // Collect ALL edges from ALL parties for this reviewer
    const edges: ComparisonEdge[] = [];
    allParties.forEach(party => {
      party.songRatings
        .filter(r => r.reviewerId === reviewerId)
        .forEach(rating => {
          // Process betterThan edges: this song is better than others
          rating.betterThan.forEach(worseSongId => {
            edges.push({
              betterSongId: rating.songId,
              worseSongId: worseSongId,
              reviewerId: reviewerId,
            });
          });
          
          // Process worseThan edges: this song is worse than others
          rating.worseThan.forEach(betterSongId => {
            edges.push({
              betterSongId: betterSongId,
              worseSongId: rating.songId,
              reviewerId: reviewerId,
            });
          });
        });
    });

    console.log(`  Found ${edges.length} comparison edges across all parties`);
    
    // Log all edges for debugging with scores
    if (edges.length > 0) {
      console.log('  Edges with scores:');
      edges.forEach(e => {
        const betterNode = nodes.get(e.betterSongId);
        const worseNode = nodes.get(e.worseSongId);
        console.log(`    ${e.betterSongId.slice(0,8)}(${betterNode?.score}) > ${e.worseSongId.slice(0,8)}(${worseNode?.score})`);
      });
    }

    if (edges.length === 0) {
      return;
    }

    let iteration = 0;
    let hasConverged = false;

    while (iteration < maxIterations && !hasConverged) {
      let maxChange = 0;

      edges.forEach(edge => {
        const nodeA = nodes.get(edge.betterSongId);
        const nodeB = nodes.get(edge.worseSongId);

        if (!nodeA || !nodeB) return;

        const scoreA = nodeA.score;
        const scoreB = nodeB.score;

        // If A should be better than B but isn't (A <= B), adjust
        if (scoreA <= scoreB) {
          // For equal scores, use minimum adjustment to separate them
          // For violated constraints, use larger adjustment based on difference
          const adjustment = scoreA === scoreB 
            ? adjustmentIncrement 
            : Math.min(adjustmentIncrement, (scoreB - scoreA) / 2 + adjustmentIncrement);
          
          nodeA.score += adjustment;
          nodeB.score -= adjustment;
          
          nodeA.score = Math.max(0, Math.min(10, nodeA.score));
          nodeB.score = Math.max(0, Math.min(10, nodeB.score));
          
          maxChange = Math.max(maxChange, adjustment);
        }
      });

      if (maxChange < convergenceThreshold) {
        hasConverged = true;
      }

      iteration++;
    }

    console.log(`  Converged after ${iteration} iterations`);

    // Log all songs that have comparisons
    const songsWithComparisons = new Set<string>();
    edges.forEach(edge => {
      songsWithComparisons.add(edge.betterSongId);
      songsWithComparisons.add(edge.worseSongId);
    });

    // Apply adjusted scores back to ALL parties
    nodes.forEach((node, songId) => {
      const newScore = Math.round(node.score * 10) / 10;
      
      // Update this song's rating in every party where it appears
      allParties.forEach(party => {
        const ratingIndex = party.songRatings.findIndex(
          r => r.songId === songId && r.reviewerId === reviewerId
        );
        if (ratingIndex !== -1) {
          const oldScore = party.songRatings[ratingIndex].rawScore;
          party.songRatings[ratingIndex] = {
            ...party.songRatings[ratingIndex],
            adjustedScore: newScore,
          };
          
          // Log changes
          if (songsWithComparisons.has(songId) && Math.abs(newScore - oldScore) > 0.01) {
            console.log(`  Song ${songId.slice(0,8)}: raw=${oldScore} adjusted=${newScore} (${newScore > oldScore ? '+' : ''}${(newScore - oldScore).toFixed(1)})`);
          }
        }
      });
    });
  });

  console.log('\n=== CALCULATION COMPLETE ===');
  return allParties;
}
