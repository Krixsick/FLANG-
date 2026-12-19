# last year.

A little golden-hour world for the house: walk Hammy Boom around the meadow, find the glowing Easter eggs (photos and the house video), and read everyone's notes in the wishing well.

Built with Vite, React Three Fiber and three.js. Models are made in Blender; Hammy's walk, run and idle come from Mixamo.

## Run it

```bash
npm install
npm run dev
```

## Edit the content

- `public/memories/memories.json`: the Easter eggs. Which prop, where (`at` = map coordinates from -50 to 50; press **P** in-game to print your position), title and photo or video.
- `public/notes.json`: the wishing-well notes.
- `public/audio/final-duet.mp3`: background music (set in `src/config.js`).
- `public/models/`: Blender exports (GLB, with Apply Modifiers on).
- Mixamo clips: put the FBX files one folder above this project and run `node tools/bake-anims.mjs`.

## Deploy

Import the repo on Vercel. `vercel.json` already sets up the Vite build.
