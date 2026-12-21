# One Tree on the Braga tree

At Christmas the Natal tree on the Praça da República carries drawn ornaments from One Tree, the owner's shared Christmas tree at https://xmas-tree.online. Players can draw one by the tree and hang it there.

## How it works

- **Source.** The ornaments of the `braga` room come first. Free places are filled from the world tree (`main` room). Desktop shows up to 160, phones up to 64.
- **Live.** The client opens the One Tree socket `wss://xmas-tree.online/api/live?room=braga`. Every One Tree change pings every room, so this one socket also hears the world tree. On a ping the client fetches `/api/tree` for both rooms again and loads only the new images from `/api/imgs`.
- **Network gate.** Nothing loads until the dressing shows the tree and the viewer is within 700 m of it. The socket closes 2 minutes after the viewer leaves or the page is hidden.
- **Drawing.** Within 18 m of the tree the HUD offers *Enfeite* (key O). The pad posts to `/api/draw` with `room: "braga"`. One Tree moderates the drawing and the name. The client then polls `/api/o/<id>` every 3 s for up to 4 minutes. The id and the delete token stay in `localStorage` under `braga-onetree-mine`.
- **Drawing on the GPU.** One `InstancedMesh` draws every ornament from one canvas atlas, so the whole tree of ornaments costs one draw call. The sway runs in the vertex shader. Each ornament has a fixed place on the cone, chosen from its id. Older ornaments keep their place when new ones arrive (`layoutPoints`).

## Files

| File | Role |
|---|---|
| `src/one-tree-core.js` | Pure logic: API origin, hang points, layout, room order, image batches, atlas cells. Tests in `scripts/one-tree.test.mjs`. |
| `src/one-tree.js` | Mesh, atlas, network, live socket, HUD action, status polling. |
| `src/one-tree-pad.js`, `src/one-tree.css` | The drawing pad dialog. |
| `src/one-tree-shapes.js` | The six public ornament shapes, ported from One Tree `public/shapes.js`. |

## The server side

The One Tree Worker lives in `~/Dev/christmas-tree` (not a git repository). It needs:

- the `braga` entry in `ROOMS` in `src/worker.js`;
- CORS on `/api/tree`, `/api/depth`, `/api/imgs`, `/api/draw` and `/api/o/<id>` for `https://braga-3d.com`, `https://www.braga-3d.com`, `capacitor://localhost` (the iOS app) and localhost. The admin API gets no CORS.

Deploy with `npx wrangler deploy` in that folder, and roll back with `npx wrangler rollback`. One Tree stops taking drawings at `FREEZE_AT` (2027-01-07). After that the pad says the tree is closed.

## Testing locally

1. In `~/Dev/christmas-tree`: `npx wrangler dev --port 8799`. Without `OPENAI_API_KEY`, every drawing waits. Approve one with `POST /api/admin/set {id, status: "ok"}` and the header `x-admin-token: dev-admin`.
2. Open the app with `?onetree=http://localhost:8799`. The client accepts only a localhost origin there.

## Privacy

`public/privacy.html` names xmas-tree.online in all three languages. Change that item when this feature changes what it sends.
