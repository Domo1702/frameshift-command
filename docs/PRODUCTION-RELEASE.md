# Production release procedure

The private source repository builds installers; the public releases repository distributes only verified artifacts and documentation. Run the manually dispatched **Production Release** workflow on protected master after merging the reviewed release PR. The workflow does not publish or change the public update feed.

Configure the original updater signing credentials as private repository Actions secrets: `TAURI_SIGNING_PRIVATE_KEY` (contents of the existing key, not its local path) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Never commit the key or password. Do not generate a replacement. The existing public verification key and production application identifier must remain unchanged.

Download Windows and Linux artifacts from the same successful run. Review source SHA, installer versions, checksums, bundled native HUD and notices, and signature verification against the existing Windows updater key. Perform a production upgrade smoke check using a backed-up or isolated profile. Linux packages use manual updates. Create a draft v2.0.0 release in the public repository and upload only the installers, Windows detached signature, latest.json and checksums; do not upload source, CI logs or credentials. Publish only after explicit owner approval. Update the public README at publication, preserving existing v1.0.1 links until then.
