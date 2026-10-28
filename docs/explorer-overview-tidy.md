> Promoted to stable v0.10.6 with user release authorisation. See [stable acceptance](RELEASE-0.10.6.md). The Preview evidence below describes the original test build.

# Explorer overview alignment and discovery labels

Current System keeps body labels, types and biological counts in separate columns. Body names and their discovery icons stay within the body cell; full system names can wrap without colliding with Copy. Existing scan, arrival and Cartographic details remain available through the existing actions/tooltips.

The Route overview now has a visible Discovery column with icon and compact label: Known (previously discovered), New (undiscovered when recorded), or Unknown (no recorded discovery flag). A Planet caption identifies a specific body target; system-only stops explicitly use Arrival star evidence. Prior discovery is taken only from the relevant recorded journal flag, never from this Commander's route visits or a different planet. It does not establish previous landings or first-footfall eligibility.

Planet routes display the short body name as the primary destination and its system beneath, with the full system available in the tooltip. Copy continues to copy the system name. Scans recorded / Awaiting scan remain separate from prior discovery. Long labels wrap or truncate at safe boundaries without spilling into adjacent cells; navigation, route positions and existing clipboard controls are preserved.

Validation: TypeScript passed; five route summary tests passed; 13 focused overview/discovery browser checks passed. These include six long-name viewport sizes, known/new/unknown planet evidence, arrival-star scope and horizontal multi-digit route positions. Existing balanced/simple overview responsiveness checks cover eight viewport sizes, including the primary 1064×921 client area of a 1080×960 native window. React review retained stable keys, existing hooks, navigation and accessible discovery descriptions; no new data requests or timers were introduced.

Screenshots use synthetic data. The installer and packaged native acceptance are recorded in [verification](explorer-overview-tidy-verification.json). This work is on the shared Preview branch only; stable/public remains v0.10.5.

Native lifecycle acceptance passed 20 workflows on the initial Preview layout. The previous 52px route-number width was then restored to retain space for longer positions; all 13 browser checks, including final responsive geometry, passed again. [Native receipt](explorer-overview-native-verification.json).
