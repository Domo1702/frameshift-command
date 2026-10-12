# Command dashboard reference implementation

The UI reference is the working dashboard inside the monitor in the user-provided concept. The surrounding poster, feature cards and roadmap are not part of the application.

The new default has a full-width Current System panel containing faction influence, signal sources, mining hotspots and accepted missions; a Ship Builder / Materials / Engineers row; and a Traders / AI Search / orbital artwork row. Column proportions, thin cyan borders, orange accents, compact navigation and source bar follow the reference. Narrow windows stack the panels and keep larger readings. Existing customization and saved layouts remain available; the prior layout is preserved during migration.

Real journal records replace the reference's sample names/counts. Unobserved signal types remain dashes, missing faction influence remains unknown, and accepted missions are explicitly distinguished from mission-board offers. Ship slots use observed fitted modules and bundled hull capacities; unknown loadouts are not treated as empty. Engineering rows show recorded modifiers. Traders are on-demand opt-in Spansh reports within 100 LY of the journal origin, with cache dates retained. Inara in the source bar denotes bundled engineer references, not a live account adapter.

## Decorative raster asset

Saved asset: `public/art/command-orbit.png`. Generated with the built-in image-generation tool using the user's concept as a style reference. It is decorative scenery, not a live station rendering. Original generated file was copied into the project; images load locally without runtime remote requests.

Final prompt:

Use case: stylized-concept. Asset type: decorative space-art background for a working desktop dashboard. Input image is a STYLE REFERENCE ONLY: match the cinematic orbital artwork in the small lower-right panel INSIDE its monitor, not the poster or interface. Create a standalone landscape space illustration: an angular dark orbital station at lower left with restrained orange lights, a luminous blue planet and fine curved ring filling the right half, deep black/navy space, sparse stars, atmospheric blue edge light, and one warm orange distant sun near left. Realistic hard-surface science-fiction rendering, crisp fine detail, restrained high contrast, moody and elegant. Leave dark negative space in the lower left for separately rendered interface copy. Entire frame must be artwork, no monitor frame, UI, panels, borders, logos, letters, captions, watermark or text. Wide 16:9 composition.
