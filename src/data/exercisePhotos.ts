/**
 * Workout photos we may use: each one's licence was read on its own page (public domain, CC0, CC BY, CC BY-SA or the Pexels licence), and it was
 * looked at to make sure it shows this exact movement. An exercise without one shows its written steps. Files are kept with the app.
 */
export interface MovePhoto { /** Path inside public/. */ file: string; by: string; page: string; lic: string; licUrl?: string; /** Exercises it is a true picture of. */ names: RegExp }
export const PHOTOS: Record<string, MovePhoto> = {
  jogging: { file: 'wellness/7880276.webp', by: 'Pexels', page: 'https://www.pexels.com/photo/7880276/', lic: 'Pexels licence', licUrl: 'https://www.pexels.com/license/', names: /^(trail running\/walking|jogging|outdoor run(ning)?)$/i },
};
export const photoOf = (name: string) => Object.keys(PHOTOS).find((k) => PHOTOS[k].names.test(name.trim()));
