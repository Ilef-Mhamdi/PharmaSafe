# PharmaSafe knowledge graph schema (Neo4j)

Version 1, December 2026. Covers cahier sections 6.4, 8 and 17.

## Principles

- **PostgreSQL is the source of truth.** The graph is a read-only copy, rebuilt from PostgreSQL by
  `pharmasafe-backend/backend/scripts/sync_graph.py`. Never edit the graph by hand.
- The graph holds **retrieved evidence from listed sources** (RxNorm, RxClass, DDInter, a local brand
  mapping, openFDA report counts). It holds no model predictions and no LLM-generated text.
- Every node and every relationship carries a `source` property, so each statement can be traced back.
- Relations are **potential** and come from the listed sources. They are not clinical conclusions.
  Pharmacist verification is recommended.
- The graph is rebuilt, not patched: running the sync twice gives the same graph.

## Nodes

| Label | Key (unique) | Properties | Built from |
|---|---|---|---|
| `Drug` (an ingredient) | `rxcui` | `name`, `tty` (IN), `pg_id`, `source` | table `drugs` |
| `DrugClass` | `uid` = `<source>:<class_id>` | `class_id`, `name`, `class_type` (ATC1-4 or EPC), `source` | table `drug_classes` |
| `Brand` | `name` (normalised, lowercase) | `display_name`, `source` | table `drug_brands` |
| `AdverseEffect` (a reported reaction term) | `name` | `source` | table `adverse_events` |
| `Source` | `name` | `url`, `licence`, `retrieved_on` | table `sources` |

`Brand` also holds a few Arabic generic names stored in `drug_brands` (for example the Arabic name
of metformin). They are local names, not commercial brands.

## Relationships

| Relationship | Meaning | Properties |
|---|---|---|
| `(Brand)-[:CONTAINS]->(Drug)` | the local name maps to this active ingredient | `source` (local_mapping) |
| `(Drug)-[:IN_CLASS]->(DrugClass)` | the class is listed for the ingredient in RxClass | `source` (rxclass:ATC or rxclass:EPC) |
| `(Drug)-[:INTERACTS_WITH]->(Drug)` | a potential interaction is listed in DDInter | `source` (ddinter), `severity`, `source_rows` |
| `(Drug\|DrugClass\|Brand\|AdverseEffect)-[:SOURCED_FROM]->(Source)` | provenance of the node | `source` |
| `(Drug)-[:REPORTED_REACTION]->(AdverseEffect)` | reported association, not confirmed causality (openFDA/FAERS) | `report_count`, `source` (import:openfda), `retrieved_at` |

Notes:

- `INTERACTS_WITH` is stored once per pair, from the lower to the higher PostgreSQL drug id.
  Queries read it **without direction**.
- `severity` is the label given by DDInter (major, moderate, minor, unknown). It is not our
  assessment. `unknown` means the source did not specify a severity.
- `source_rows` is how many DDInter rows were merged into the pair. When several rows disagree,
  the highest severity is kept.
- `REPORTED_REACTION` is a **reported association, not confirmed causality** (cahier 6.7). Reports
  are voluntary, there is no number of exposed people, duplicates and under-reporting are possible,
  and `report_count` must not be read or compared as a risk. A report can list several drugs.
- The `source` property keeps the value stored in PostgreSQL. Provenance nodes use this mapping:
  `import:rxnorm` -> `import:rxnorm`, `rxclass:ATC` and `rxclass:EPC` -> `import:rxclass`,
  `ddinter` -> `ddinter`, `local_mapping` -> `local_mapping`, `import:openfda` -> `import:openfda`.

## Constraints

```cypher
CREATE CONSTRAINT drug_rxcui IF NOT EXISTS FOR (d:Drug) REQUIRE d.rxcui IS UNIQUE;
CREATE CONSTRAINT class_uid IF NOT EXISTS FOR (c:DrugClass) REQUIRE c.uid IS UNIQUE;
CREATE CONSTRAINT brand_name IF NOT EXISTS FOR (b:Brand) REQUIRE b.name IS UNIQUE;
CREATE CONSTRAINT effect_name IF NOT EXISTS FOR (e:AdverseEffect) REQUIRE e.name IS UNIQUE;
CREATE CONSTRAINT source_name IF NOT EXISTS FOR (s:Source) REQUIRE s.name IS UNIQUE;
```

## What the sync loads (measured on 2026-12-15)

- **Drugs:** all 1778 ingredients.
- **Classes:** 1034 classes (ATC 576, EPC 458) and 3175 `IN_CLASS` relations. 163 ingredients have
  no class.
- **Brands:** 58 entries and 60 `CONTAINS` relations. A brand whose ingredient name does not match
  a drug exactly is skipped and reported.
- **Interactions:** only rows where both drugs are linked: 153,932 of 160,235 rows. The 6,303
  unlinked rows are not loaded. Two rows link a drug to itself and are skipped. The linked rows
  contain 146,770 distinct pairs (major 25,125, moderate 85,826, minor 6,032, unknown 29,787), as printed by the sync script on 2026-12-15.
- **Reported reactions (measured on 2026-12-17):** 185 `AdverseEffect` nodes and 1200
  `REPORTED_REACTION` relations for 60 of 63 ingredients searched.
- **Idempotent:** every node and relationship is created with `MERGE` on its unique key.

## Example queries

Neighbours of a drug (interactions, either direction):

```cypher
MATCH (d:Drug {rxcui: $rxcui})-[r:INTERACTS_WITH]-(o:Drug)
WHERE r.severity IN $severities
RETURN o.name, r.severity, r.source
ORDER BY r.severity LIMIT $limit;
```

Ingredient, its brands and its classes:

```cypher
MATCH (d:Drug {rxcui: $rxcui})
OPTIONAL MATCH (b:Brand)-[:CONTAINS]->(d)
OPTIONAL MATCH (d)-[:IN_CLASS]->(c:DrugClass)
RETURN d.name, collect(DISTINCT b.display_name) AS brands, collect(DISTINCT c.name) AS classes;
```

Relation between two drugs:

```cypher
MATCH (a:Drug {rxcui: $a}), (b:Drug {rxcui: $b})
OPTIONAL MATCH (a)-[r:INTERACTS_WITH]-(b)
OPTIONAL MATCH (a)-[:IN_CLASS]->(c:DrugClass)<-[:IN_CLASS]-(b)
RETURN r.severity, collect(DISTINCT c.name) AS shared_classes;
```

## Wording rules for the API and the pages

- Write "potential interaction listed in DDInter, pharmacist verification recommended". Never
  "dangerous" or "safe".
- Show severity as "severity according to the source". Show `unknown` as "severity not specified
  by the source".
- Only a direct `INTERACTS_WITH` relation is a listed potential interaction. A path through other
  drugs or shared classes is an exploration aid and says nothing about the two end drugs.
- The page carries this note: "Relations come from the listed sources; potential interactions
  need pharmacist verification."

## Limits (for the report)

- Ingredient level only: combination products are not modelled (known limit of the project).
- Only ATC levels 1 to 4 and EPC classes are loaded. MED-RT relations (indications,
  contraindications, mechanisms) are not loaded.
- 163 of 1778 ingredients have no class. 6,303 interaction rows have a drug that is not linked
  to our `drugs` table and are not in the graph.
- Local brand mappings must be verified by a pharmacist before real use.
- openFDA: only the 20 most reported terms per ingredient are stored, for ingredients used by our
  medications. Ingredients are matched by the words of the substance name.
- No evaluation metric has been measured on the graph yet (cahier 17): "not measured".