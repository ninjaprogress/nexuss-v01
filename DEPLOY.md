# Deploy NEXUS V1

## Fastest: Netlify drag-and-drop

1. Extract `NEXUS-V1.zip`.
2. Sign in to Netlify.
3. Choose **Add new project → Deploy manually**.
4. Drag the extracted `NEXUS-V1` folder into Netlify.
5. Netlify will publish the folder as-is; there is no build step.
6. Open the HTTPS URL on both devices.

## GitHub → Netlify

1. Create a new GitHub repo such as `NEXUS-V1`.
2. Upload all project files to the repository root.
3. In Netlify choose **Add new project → Import an existing project**.
4. Select the repo.
5. Build command: leave blank.
6. Publish directory: `.`
7. Deploy.

## Local test

```bash
cd NEXUS-V1
python -m http.server 8080
```

Open `http://localhost:8080` in two browser profiles. Public deployment is recommended for testing across phones because service workers and WebRTC browser features work best on HTTPS.
