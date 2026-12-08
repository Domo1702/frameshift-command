# Speech normalization

Speech interpolation currently carries whole credit amounts, body names, mineral names and biological names. Credit amounts stay ungrouped decimal digits for the selected Supertonic model language. Unit words and sentence order belong to the speech catalogue. Native listening review is needed to validate number reading and grammatical agreement.

The final preparation collapses Unicode whitespace, turns sentence periods into pauses and keeps embedded decimal separators. It preserves accented and Cyrillic letters. Names are filtered through the existing plain-name boundary and inserted once. A missing required game name fails speech preparation for that job. Manual samples reject control and bidi formatting characters and use bounded plain UTF-8 input.

The audited automatic speakers do not emit signed coordinates, fractional distances, formatted time, scientific notation or temperatures as speech arguments. Add a typed formatter and locale fixtures when a spoken producer begins providing one of those values.
