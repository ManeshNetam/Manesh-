# Universal 3D Movie Studio — one-scene backend

- Node.js 18+ service.
- Serves the Studio HTML at `/`.
- `GET /health` checks service status.
- `POST /api/movie/quote` returns a quote only; it does not create a prediction.
- `POST /api/movie/generate` requires `confirmedPaidGeneration: true` and submits exactly one scene to `minimax/video-01`.
- `GET /api/movie/status/:id` checks a prediction.

## Deploy
1. Create a Node web service from this repository.
2. Build command: leave blank; Start command: `npm start`.
3. Set the private environment variable `REPLICATE_API_TOKEN` in the host dashboard only. Never commit the real token.
4. After deploy, check `/health`. The app is not live until this check succeeds and the token is configured.

## Cost and safety
Replicate currently lists MiniMax Video-01 at US$0.50 per output video; taxes, currency conversion and provider pricing can change. Check the provider's billing page before confirming. A quote does not submit a job. Paid generation is blocked unless the user explicitly confirms.

## Verification status
Source files are committed, but deployment and live API generation have not yet been tested.
