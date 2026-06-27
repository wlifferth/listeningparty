# 🎵 Listening Party

A desktop application for hosting album listening parties with comparative song ratings and adjusted scoring.

## Features

### 1. Album Management
- Add albums with complete track listings
- Store album metadata (title, artist, songs)
- Delete albums when no longer needed

### 2. Reviewer Profiles
- Create reviewer profiles with custom colors
- Manage multiple reviewers for your listening parties
- Visual color coding for easy identification

### 3. Listening Party Sessions
- Create listening parties for specific albums
- Select which reviewers will participate
- Track progress through the album

### 4. Song Rating System
- Rate each song on a scale of 0-10
- **Comparative Rating System**: After rating a song (if you've rated other songs before), you'll be asked 3 comparisons with songs close to your current rating
- **Adjusted Scores**: Based on your comparisons, the system calculates an adjusted score that better reflects your preferences
- Comparisons are stored as `better_than` and `worse_than` relationships

### 5. Album Rating & Final Score
- After all songs are rated, provide an overall album rating (0-10)
- **Final Score Calculation**: 
  - 50% weight: Average of all song scores (adjusted scores)
  - 50% weight: Whole album rating
- Complete scoring for all reviewers in the party

## Tech Stack

- **Electron**: Desktop application framework
- **React**: UI framework
- **TypeScript**: Type-safe development
- **TailwindCSS**: Modern styling
- **Vite**: Fast build tool
- **Lucide React**: Beautiful icons

## Installation

```bash
npm install
```

## Development

Run the app in development mode:

```bash
npm run dev
```

This will start both the Vite dev server and Electron.

## Building

Build the application for distribution:

```bash
npm run build
```

The built application will be in the `release/` directory.

## How It Works

### Comparative Rating Algorithm

1. **Initial Rating**: User provides a raw score (0-10) for a song
2. **Comparison Selection**: System selects up to 3 previously rated songs with scores closest to the current rating
3. **Comparison Questions**: User answers whether the current song is better or worse than each comparison song
4. **Score Adjustment**: 
   - If marked "better than" a song but scored lower, score is increased
   - If marked "worse than" a song but scored higher, score is decreased
   - Adjustments ensure consistency with user's stated preferences
5. **Final Adjusted Score**: Calculated score that reflects both the raw rating and comparative judgments

### Data Persistence

All data is stored locally using Electron's file system API in your user data directory. The data includes:
- Albums and songs
- Reviewer profiles
- Listening party sessions
- All ratings and comparisons

## Usage Flow

1. **Setup**:
   - Add albums you want to review
   - Create reviewer profiles

2. **Start a Party**:
   - Create a new listening party
   - Select an album and reviewers

3. **Rate Songs**:
   - Each reviewer rates each song
   - Answer comparison questions (after first song)
   - System calculates adjusted scores

4. **Album Rating**:
   - After all songs are rated, each reviewer provides an overall album score
   - Final scores are calculated automatically

5. **View Results**:
   - See all ratings and final scores
   - Compare different reviewers' perspectives

## License

MIT
