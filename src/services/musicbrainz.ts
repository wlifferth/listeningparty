const MUSICBRAINZ_API = 'https://musicbrainz.org/ws/2';
const APP_NAME = 'ListeningParty';
const APP_VERSION = '1.0.0';
const CONTACT = 'your-email@example.com';

interface MusicBrainzRelease {
  id: string;
  title: string;
  'artist-credit': Array<{
    name: string;
    artist: {
      name: string;
    };
  }>;
  date?: string;
  media?: Array<{
    tracks?: Array<{
      id: string;
      title: string;
      position: number;
      length?: number;
    }>;
  }>;
}

interface SearchResult {
  id: string;
  title: string;
  artist: string;
  date?: string;
  trackCount?: number;
}

interface AlbumDetails {
  id: string;
  title: string;
  artist: string;
  date?: string;
  tracks: Array<{
    title: string;
    position: number;
  }>;
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function searchAlbums(query: string): Promise<SearchResult[]> {
  try {
    const params = new URLSearchParams({
      query: query,
      fmt: 'json',
      limit: '10',
    });

    const response = await fetch(
      `${MUSICBRAINZ_API}/release/?${params}`,
      {
        headers: {
          'User-Agent': `${APP_NAME}/${APP_VERSION} ( ${CONTACT} )`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`MusicBrainz API error: ${response.status}`);
    }

    const data = await response.json();
    
    return (data.releases || []).map((release: MusicBrainzRelease) => ({
      id: release.id,
      title: release.title,
      artist: release['artist-credit']?.[0]?.name || 'Unknown Artist',
      date: release.date,
      trackCount: release.media?.[0]?.tracks?.length,
    }));
  } catch (error) {
    console.error('Error searching albums:', error);
    throw error;
  }
}

export async function getAlbumDetails(releaseId: string): Promise<AlbumDetails | null> {
  try {
    await delay(1000);

    const params = new URLSearchParams({
      fmt: 'json',
      inc: 'recordings artist-credits',
    });

    const response = await fetch(
      `${MUSICBRAINZ_API}/release/${releaseId}?${params}`,
      {
        headers: {
          'User-Agent': `${APP_NAME}/${APP_VERSION} ( ${CONTACT} )`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`MusicBrainz API error: ${response.status}`);
    }

    const release: MusicBrainzRelease = await response.json();

    const tracks = release.media?.[0]?.tracks || [];

    return {
      id: release.id,
      title: release.title,
      artist: release['artist-credit']?.[0]?.name || 'Unknown Artist',
      date: release.date,
      tracks: tracks.map(track => ({
        title: track.title,
        position: track.position,
      })),
    };
  } catch (error) {
    console.error('Error fetching album details:', error);
    return null;
  }
}
