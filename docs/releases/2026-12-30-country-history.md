# Published country history · 4.1.0

The site previously calculated the current rating while the database history writer still produced 2.0.0. Restore one real baseline for the approved 30 December snapshot, never a fabricated trend. No score, source approval, formula, V2 lookup or historic snapshot changes.

- Validate the version, date, ISO set, 214 scores and matching score components. Capture full and provisional results with their actual weights, limitations, source vintages, overlay minimums and arithmetic.
- Once a published snapshot reaches production on main, append the record and 642 evidence links as one transaction. Check the database before and after committing. Take an advisory lock; verify exact retries; reject conflicting dates, missing rows and altered evidence. Use a publication source distinct from source-monitoring feeds.
- The current country API uses only completed successful runs for the requested version and returns the publication date separately from the time stored. Discard responses belonging to another profile or version. A trend needs two real comparable observations.
- Production recovery: inspect the current deployment and the database readback first. Re-run the same verified publication job only for the active main deployment. A mismatched baseline needs investigation, not an overwrite. Reverting code does not erase history.

Rehearsed with a socket-only PostgreSQL test cluster: rollback, concurrent writers, identical retry and tamper detection. The final live acceptance record is kept separately from the source tree.
