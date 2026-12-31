# ApplyKit

A side panel for job applications. Save your details and documents once, then drag them into any application form.

- Up to 4 profiles, each opened with a 6-digit PIN
- Separate form page for entering and editing details
- Drag-and-drop board; clicking a value copies it
- Documents (resume and others) stored per profile, up to 10 files of 5 MB each
- Company tracker: save where you applied, update the status, and keep rejected ones in a collapsed section; deleted ones go to a Bin where you can restore them or delete them forever; each company has its own log of changes
- Announcements shared by all profiles: post a list of companies (one click adds a company to your tracker) or free text

Stack: React (Vite), Node.js, Express, MongoDB.

## Run locally

1. `npm install`
2. `npm run build`
3. `npm start` and open http://localhost:4000

Without a `.env` file, data is saved locally in `.data/`. To use MongoDB locally, copy `.env.example` to `.env` and fill in `MONGODB_URI` and `JWT_SECRET`.

For development with hot reload, run `npm run dev:server` and `npm run dev:client` in two terminals and open the Vite URL.

## Deploy on Render

1. Create a free MongoDB Atlas cluster and copy its connection string. Allow network access from your host (0.0.0.0/0 works for Render).
2. Push this folder to a Git repository.
3. Create a Web Service on Render:
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Environment: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` (32+ characters), and optionally `INVITE_CODE`

Set `INVITE_CODE` before sharing the link so strangers cannot take the 4 profile slots.

## Dragging documents into other websites

Browsers block one website from dropping a file into another. The Chrome extension in `extension/` handles this. It also opens announcement and company job links in a new window on the right half of the screen.

1. Open `chrome://extensions` and turn on Developer mode.
2. Click Load unpacked and choose the `extension` folder.
3. Click the extension icon and set your ApplyKit address (default `https://applyhelper.onrender.com`; use `http://localhost:4000` when running locally).
4. Refresh ApplyKit and the job application page, then drag a document onto the upload box.

## Resetting a forgotten PIN

There is no reset screen. Delete that user's document in the `users` collection in MongoDB Atlas, and their files in `docfiles` where `owner` matches that user's `_id`.
