# Sunken City

**A developer portfolio at the bottom of the sea.** You pilot a small yellow submarine through a sunken marble city, and find my skills, projects and work history lying around in it.

**[Dive in at anshulkumar.me](https://anshulkumar.me)**

[![Trailer: the submarine passes the city gate, the tablets, the shipwreck, the temple, the habitat and the beacon, and goes on into the dark](docs/trailer.webp)](docs/trailer.mp4)

*Sixteen seconds of the game itself. [Watch the trailer with sound](docs/trailer.mp4).*

![The title screen: the city gate, its two armoured guards and the submarine K-130](docs/screenshots/start.jpg)

## What's down there

| | |
| --- | --- |
| ![Avenue of stone tablets](docs/screenshots/skills.jpg) | ![Sunken galleon and its treasure chests](docs/screenshots/projects.jpg) |
| **Avenue of tablets.** One skill carved on each stone. | **The shipwreck.** Every treasure chest holds a project. |
| ![Temple with bronze doors](docs/screenshots/experience.jpg) | ![Lit glass habitat](docs/screenshots/about.jpg) |
| **The temple.** One bronze door for each job. | **The habitat.** Who I am. The power is still on. |
| ![Beacon in the dark](docs/screenshots/beacon.jpg) | ![Warning sign on a steel gantry](docs/screenshots/last-line.jpg) |
| **The beacon.** It still transmits, so you can send me a message. | **The last line of exploration.** The chart ends at this sign. |
| ![Broken notice at the edge of the map](docs/screenshots/no-signal.jpg) | ![A wrecked submarine beside a tooth larger than itself](docs/screenshots/k-129.jpg) |
| **No signal.** Nobody has explored out here. VEX, your onboard computer, would like you to turn around. | **K-129.** The submarine before yours. Look at what is stuck in the sand next to it. |

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` | Steer |
| `Space` / `Q` | Up / down |
| `E` | Scan |
| `L` | Logbook |
| `Esc` | Close |

Drag to look around. On a phone, the left thumb steers. You can also jump to any place from the menu.

Scan everything in the logbook and something comes up beside the shipwreck.

<img src="docs/screenshots/phone.jpg" width="240" alt="The game on a phone, with a thumb stick and up and down buttons">

In a hurry? `/resume` is a plain, printable résumé page that never loads the 3D code.

## Run it

You need Node.js 18 or newer.

```bash
npm install
npm run dev       # development server
npm run build     # type check and production build, into dist/
npm run preview   # serve the production build
```

The contact form uses [Web3Forms](https://web3forms.com). Copy `.env.example` to `.env` and add your key. Without one, everything else works and the form shows an error with an email link.

## How it's built

- **React 18, TypeScript and Vite** for the app and the interface.
- **three.js**, used directly, for the world. The title screen appears first and the 3D code loads behind it.
- **Zustand** for the state shared between the game and the interface.
- **Built in code:** the city, the submarine, the jellyfish, the city gate and its two guards. Signs and carvings are painted onto canvases.
- **Real surfaces and scans.** Marble, bronze and paint wear by shader, from photographed surfaces: verdigris in the hollows, streaks down the walls, shells in patches. The ship, stones, corals, fish, temple lions, frieze, capitals and fallen colossus are 3D scans and artist-made models, simplified, swapped for lighter copies at a distance, and loaded in the background (about 28 MB, 11 MB on phones). Add `?old` to the address to see the city without them. Thank you to [everyone who made them](public/models/CREDITS.md).
- **Real animals past the last line.** The megalodon is a sculpted great white with rows of a real, scanned megalodon tooth; the unknown creature is a real fish, the warasubo eel goby, bent along its own trail; K-129 is this game's own submarine, crushed and rusted by code, under one of those teeth. The whale skeleton, spider crab, giant isopod and stingrays are scans too.
- **Nothing is printed.** Names are cut into the marble with a V-shaped groove that catches the light, engraved and waxed in brass, or stencilled on steel that has rusted since. Each letter is set a hair out of line, by hand rather than by keyboard. The habitat is furnished with scanned furniture, and a radar set stands at the beacon.
- **Real sound.** Down to the habitat you hear only the submarine. After it come NOAA's underwater recordings: whales slowed down until they sound far too big, and breaking ice. The megalodon is a seal, a pilot whale and a humpback, slowed down. Her bite is mixed from National Park Service recordings of sea lions, killer whales, a humpback and a feeding grizzly. Each has a synthesised stand-in if it cannot load. [Sources](public/sounds/CREDITS.md).
- **Every text in one place.** What VEX says, what the signs say, every button and panel, and the résumé data are JSON files in [`src/content`](src/content/README.md). Change a line there and it changes in the city.
- **No pauses.** Every material, shape and texture is drawn once out of sight before it is needed, so nothing compiles mid-dive. Scenery is cut into strips and left out once it is behind you or lost in the murk. The game paces itself to the screen, and only simplifies the picture if the machine cannot keep up.
- **Custom shaders** for the light on the seabed, the swaying weeds and the swimming animals, with ambient occlusion from [N8AO](https://github.com/N8python/n8ao).
- **It adapts to the machine.** Picture quality steps down by itself if frames are slow, and reduced-motion settings are respected.

```
src/
  content/     Every text on the site, as JSON. Start here to change words
  data/        The same skills, projects and jobs with their types
  game/
    engine.ts    Main loop, submarine, camera, autopilot
    layout.ts    Where everything is, worked out from the data
    world.ts     The city
    sub.ts       The submarine
    parts.ts     Columns, tablets and other props
    kit.ts       Building blocks and painted textures
    life.ts      Fish, jellyfish and other residents
    radio.ts     What VEX says
    sound.ts     What you hear, and when
    surface.ts   How stone, metal and paint age
    real.ts, reef.ts, relics.ts, deep.ts    Scanned models, and where they go
    room.ts                                 The habitat's furniture and the beacon's radar
    sign.ts                                 Carved, engraved and stencilled lettering
    store.ts     Shared state
    abyss.ts, outer.ts, aliens.ts, mega.ts    Better found by diving
  hud/         Menus, panels, logbook, contact form, touch controls
  recruiter/   The plain résumé page
```

## Changing the content

Edit the JSON files in [`src/content/`](src/content/README.md). The city makes room by itself: a new skill gets a tablet, a new project gets a treasure chest, and a new job gets a door. There is space for about 20 skills, 7 projects and 7 jobs. New jobs go at the top of the list.

## Before this

The previous version was a neon cyberpunk city: [cyber-dev-city-portfolio](https://github.com/wrath-02/cyber-dev-city-portfolio).

## Make it yours

Fork it, change it and put your own city online. Please replace what is about me first:

- everything in `src/content/`
- `anshul-kumar-resume.pdf`, `anshul-kumar.jpg`, `anshul-kumar-underwater.jpg`, `og-image.jpg` and the icons in `public/`
- the name in `public/site.webmanifest`, and the web address in `index.html`, `public/sitemap.xml`, `public/robots.txt` and `src/recruiter/Recruiter.tsx`

## License

| What | Terms |
| --- | --- |
| The code | [MIT](LICENSE). Use it for anything, and keep the copyright notice |
| 3D models and textures in `public/models/` | Made by other people: CC BY 4.0 or CC0, listed in [the model credits](public/models/CREDITS.md). If you keep them, keep the credits |
| Sounds in `public/sounds/` | Mixed from NOAA and National Park Service recordings, listed in [the sound credits](public/sounds/CREDITS.md) |
| My name, photos, résumé, and the texts about me and my work | Not included in the license. Please don't reuse them |
