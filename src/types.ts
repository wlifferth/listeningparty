export interface Song {
  id: string;
  title: string;
  trackNumber: number;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  songs: Song[];
}

export interface Reviewer {
  id: string;
  name: string;
  color: string;
}

export interface SongRating {
  songId: string;
  reviewerId: string;
  rawScore: number;
  betterThan: string[];
  worseThan: string[];
  adjustedScore?: number;
}

export interface AlbumRating {
  reviewerId: string;
  wholeAlbumScore: number;
}

export interface ListeningParty {
  id: string;
  albumId: string;
  reviewerIds: string[];
  date: string;
  songRatings: SongRating[];
  albumRatings: AlbumRating[];
  status: 'in-progress' | 'completed';
  currentSongIndex?: number;
  currentReviewerIndex?: number;
}

export interface AppData {
  albums: Album[];
  reviewers: Reviewer[];
  listeningParties: ListeningParty[];
}

declare global {
  interface Window {
    electronAPI: {
      loadData: () => Promise<AppData | null>;
      saveData: (data: AppData) => Promise<{ success: boolean; error?: string }>;
    };
  }
}
