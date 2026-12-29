# Anaayah's Perfect Home

A walkable three-storey glass mansion facing the Petronas Towers in Kuala Lumpur, built with three.js. Everything is generated in code: no downloaded models or textures.

- **Ground floor:** marble kitchen with two stoves, family dining, formal dining, entrance hall, powder room, pantry, garage. Outside: infinity pool, multi-sport court (basketball, tennis, futsal), covered terrace, garden.
- **Second floor:** five bedrooms facing the towers (one for guests), living room with a giant TV, four bathrooms, dressing room, balcony of plants and flowers.
- **Top floor:** gym, sky lounge, games room (billiards, table tennis, video games, board games), reading landing, roof terrace.

## Controls
W A S D walk, mouse looks, Shift hurries, E uses things, M opens the room list, 1 / 2 / 3 switch day, dusk and night, H shows the guide. On a phone or tablet: left thumb walks, right thumb looks.

## Run it
It uses ES modules, so open it through a web server, not by double-clicking: `node tools/serve.mjs`, then http://localhost:8830

## Changing the house
`js/plan.js` holds the floor plan; `js/floor1.js`, `floor2.js`, `floor3.js` and `grounds.js` hold the furnishing. Indoor light is baked, so after moving furniture, walls or lamps run (with the server up, needs `npm i --no-save puppeteer-core` and Microsoft Edge):

    node tools/bake.mjs 256

three.js is included under its MIT licence (`vendor/LICENSE`).
