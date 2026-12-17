# Speech queue

The existing bounded scheduler owns priority, expiry, context, category cooldowns, deduplication and starvation protection. Locale is a property of dispatch. A change to effective speech language advances the generation, cancels in-flight old-language work and removes pending manual tests. Pending gameplay jobs retain their identifiers, priority, due time, expiry and deduplication history and render using the new language. Changing only the application language while speech is independently selected preserves the running speech job. A cancelled active line is never replayed automatically.

Voice previews continue to use their existing explicit priority and stop path. Each job can produce at most one generation process. Cancelling it terminates and reaps that process; bounded WAV playback and cache cleanup remain in the worker.
