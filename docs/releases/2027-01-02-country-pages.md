# Country pages after 4.3.0 · 2 January 2027

Corrections to what the country pages say, with no change to any rating. The method is still 4.3.0. All 218 scores, bands, ranks and recommended treatments are the same as published on 1 January 2027, and nothing is added to the published history.

## What changed

- **Regions.** "Offshore / IFC" is no longer a region. The 20 places it held now sit where they are: Jersey, Guernsey, the Isle of Man and Gibraltar in Europe; 14 Caribbean and Atlantic places in the Americas; Guam and American Samoa in Asia Pacific. A new "Dependent territories only" filter finds territories in any region, and old links that asked for "Offshore / IFC" open that filter.
- **Exposure beside the score.** The overview and the printed report now say what the score measures, and show crime and conflict exposure in a row headed "Exposure, not part of the score".
- **Assessment year.** Figures taken from a FATF-style assessment show the year of that assessment, and of its latest update where there is one.
- **A country's own record of the method change.** The 17 countries whose rating moved on 1 January, and the four rated for the first time, now show that on their own record. The site-wide feed still carries one entry for the method change.
- **Band wording.** "Lower risk" is used everywhere for the lowest band.
- **Country notes.** 187 notes no longer quote a score or rank, which go out of date, and no longer say "no sanctions" where the statement on the same page says otherwise.
- **Regulators for the four new places.** Micronesia, Kiribati, Tuvalu and Puerto Rico now have research records, each read from the authority's own website. The register holds 218 jurisdictions and 649 authorities.
- **Comparisons.** A territory is now offered its state and sibling territories before its wider region, so Jersey is still compared with Guernsey, Bermuda and Cayman. Every comparison page built before the region change is still built.
- **Evidence sources for estimated territories.** Eight territories have no World Bank figures of their own and are given the weakest figure among their state and its other territories. Their sources card now says so, instead of naming the World Bank alone.
- **World map.** The map on the Countries page is now centred on 11.6 degrees east, so its edge runs through the Bering Strait instead of the middle of the Pacific. Russia and Fiji are drawn whole, and Samoa, Tonga, Niue and American Samoa sit beside the rest of the Pacific instead of alone on the far left. The Cook Islands stay on the left: no edge keeps them beside their neighbours without cutting Alaska in two. A test reads the outlines and fails if the edge ever cuts a country.

## Corrections to facts

- **United States ownership register.** Companies formed in the US have not had to report their owners to FinCEN since March 2025, and a final rule made that permanent on 14 August 2026. Only foreign companies registered to do business in the US still report. The page said the register had been live since 2024 without that limit. The register is now counted as covering part of the economy, as every other partial register is, which moves the US beneficial ownership figure from 7.3 to 7.7. That figure is shown beside the rating and is not one of its four parts: the US rating stays 3.4, Lower risk, and its recommended checks are unchanged. The advice now says to verify ownership from independent sources and to use the register only for a foreign company.
- **Financial intelligence units.** The Egmont Group list was read again on 1 January 2027 and has 186 members. Added: the Democratic Republic of the Congo, Eswatini, Madagascar and Rwanda (admitted 8 July 2026) and Nauru (31 July 2025). Removed: Pakistan, which the list does not include. Puerto Rico, Guam, the US Virgin Islands and American Samoa are shown as covered by FinCEN, because US rules count them as part of the United States (31 CFR 1010.100), instead of "not a member".
- **Serbia and Montenegro.** The only EU measure on record is Regulation (EC) No 1733/94, which bars paying claims under contracts that the UN sanctions of 1992 stopped. It is in force and restricts no ordinary business. The pages said "sectoral sanctions from the EU". They now say the country is not under country sanctions and name the rule. The trade row of the sector table moves from High to Low for both, and neither is coloured on the sanctions map layer. Their recommended treatment was already based on the narrow reading and does not move.
- **Lebanon and Zimbabwe.** Their sector-wide measures are arms embargoes, and the pages now say so, as they already did for China. Treatment is unchanged.
- **One reading everywhere.** The ratings filter, the map's sanctions layer, the CSV download, the watch list table and the comparison pages now follow the statement on the country's page. "Arms embargo only" is its own filter option and map group (China, Hong Kong, Lebanon and Zimbabwe), separate from "Sectoral". Serbia and Montenegro are found under "None", and the download adds "old claims rule only".
- **Map and comparison figures.** The three bars in the map tooltip, the "Government and rule of law" line on the country page and in search results, and the rule of law row on comparison pages used an older set of World Bank figures than the page itself. They now use the page's own 2025 figures, so Puerto Rico no longer reads "No data" in a comparison. Nine places with no World Bank figures say so instead of showing empty bars. Puerto Rico has its own dot, because its neighbours' dots covered its outline.
- **Conflict exposure.** Where the dataset has no figure for a place, the page says that, instead of saying the dataset covers independent states only.
- **Checklists.** A checklist now writes "the United States" or "the Netherlands" where the name sits inside a sentence. Ticks and notes saved before this stay with their check.

## What did not change

Scores, bands, ranks, the four-band scale, recommended treatment and the level of every row in the business impact table are identical for all 218 jurisdictions. This was checked by comparing every country's page data before and after, line by line: the only level that moved anywhere is the trade row for Serbia and Montenegro described above. The published history, the snapshot file and the workflow that records them were not touched.

## Weekly and monthly updates

The weekly and monthly updates stop at a gate before they publish. It was judging the retired 2.0.0 model, which holds no 2024 World Bank figures for the four places added on 1 January, so it would have refused every update from Sunday 3 January. The sanctions record is marked out of date eight days after its last refresh, and the last one was on 27 December, so that would have happened on Monday 4 January. The gate now judges the published method, which rates all 218, on the sources that method uses, and also refuses an update when any jurisdiction lacks sanctions coverage. When it refuses, it names the places. A test runs the gate on every change. No rating or page changed.

## Integration

`region` no longer returns "Offshore / IFC". The regulatory signal list still accepts it as a filter and answers with the 20 places it used to hold. The Egmont signal reports `present` for a territory covered by its state's unit, with the unit named in `value`. Nothing else in the API changes shape.
