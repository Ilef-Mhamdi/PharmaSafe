import { useEffect, useState, type FormEvent } from "react";
import {
  getNeighbours,
  getProfile,
  getRelation,
  graphErrorMessage,
  searchGraphDrugs,
} from "../../api/graph";
import { NeighbourGraph } from "../../components/graph/NeighbourGraph";
import { SEVERITY_COLOR, SEVERITY_LINE, SEVERITY_WIDTH } from "../../components/graph/severityStyle";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { PageHeader } from "../../components/ui/PageHeader";
import type {
  DrugSearchItem,
  GraphDrug,
  GraphSeverity,
  Neighbour,
  NeighboursResult,
  ProfileResult,
  RelationResult,
} from "../../types/graph";

const NOTE = "Relations come from the listed sources; potential interactions need pharmacist verification.";
const ALL_SEVERITIES: GraphSeverity[] = ["major", "moderate", "minor", "unknown"];
const SEVERITY_LABEL: Record<GraphSeverity, string> = {
  major: "Major",
  moderate: "Moderate",
  minor: "Minor",
  unknown: "Not specified",
};
const SEVERITY_TONE: Record<GraphSeverity, BadgeTone> = {
  major: "danger",
  moderate: "warning",
  minor: "info",
  unknown: "neutral",
};
const LIMITS = [25, 50, 100, 200];

const buttonClass =
  "rounded-xl bg-matcha-700 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButtonClass =
  "rounded-xl border border-matcha-300 bg-white px-3 py-1.5 text-sm font-semibold text-matcha-900 transition-colors hover:bg-matcha-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200";
const inputClass =
  "w-full rounded-xl border border-matcha-300 bg-white px-3 py-2 text-sm text-matcha-950 placeholder:text-matcha-900/50 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200";

function ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
      {message}
    </div>
  );
}

export default function GraphPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DrugSearchItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selected, setSelected] = useState<GraphDrug | null>(null);
  const [severities, setSeverities] = useState<GraphSeverity[]>(["major"]);
  const [limit, setLimit] = useState(50);

  const [neighbours, setNeighbours] = useState<NeighboursResult | null>(null);
  const [neighboursError, setNeighboursError] = useState<string | null>(null);
  const [loadingNeighbours, setLoadingNeighbours] = useState(false);

  const [profile, setProfile] = useState<ProfileResult | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [picked, setPicked] = useState<Neighbour | null>(null);
  const [relation, setRelation] = useState<RelationResult | null>(null);
  const [relationError, setRelationError] = useState<string | null>(null);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setLoadingNeighbours(true);
    setNeighboursError(null);
    getNeighbours(selected.rxcui, severities, limit)
      .then((data) => {
        if (!cancelled) setNeighbours(data);
      })
      .catch((err) => {
        if (!cancelled) setNeighboursError(graphErrorMessage(err, "The partners could not be loaded."));
      })
      .finally(() => {
        if (!cancelled) setLoadingNeighbours(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, severities, limit]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setProfileError(null);
    getProfile(selected.rxcui)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch((err) => {
        if (!cancelled) setProfileError(graphErrorMessage(err, "The drug details could not be loaded."));
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  useEffect(() => {
    if (!selected || !picked) return;
    let cancelled = false;
    setRelationError(null);
    getRelation(selected.rxcui, picked.rxcui)
      .then((data) => {
        if (!cancelled) setRelation(data);
      })
      .catch((err) => {
        if (!cancelled) setRelationError(graphErrorMessage(err, "The relation could not be loaded."));
      });
    return () => {
      cancelled = true;
    };
  }, [selected, picked]);

  const onSearch = async (event: FormEvent) => {
    event.preventDefault();
    const text = query.trim();
    if (text.length < 2) {
      setSearchError("Type at least 2 characters.");
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const data = await searchGraphDrugs(text);
      setResults(data.results);
    } catch (err) {
      setSearchError(graphErrorMessage(err, "The search failed. Please try again."));
    } finally {
      setSearching(false);
    }
  };

  const choose = (drug: GraphDrug) => {
    setSelected({ rxcui: drug.rxcui, name: drug.name });
    setPicked(null);
    setRelation(null);
  };

  const toggleSeverity = (severity: GraphSeverity) => {
    setSeverities((previous) => {
      if (previous.includes(severity)) {
        return previous.length === 1 ? previous : previous.filter((s) => s !== severity);
      }
      return ALL_SEVERITIES.filter((s) => s === severity || previous.includes(s));
    });
    setPicked(null);
    setRelation(null);
  };

  const changeLimit = (value: number) => {
    setLimit(value);
    setPicked(null);
    setRelation(null);
  };

  // Ignore results that belong to a drug chosen earlier.
  const current = neighbours && selected && neighbours.drug.rxcui === selected.rxcui ? neighbours : null;
  const currentProfile = profile && selected && profile.drug.rxcui === selected.rxcui ? profile : null;
  const currentRelation =
    relation && selected && picked && relation.drug_a.rxcui === selected.rxcui && relation.drug_b.rxcui === picked.rxcui
      ? relation
      : null;
  const totalPartners = current
    ? ALL_SEVERITIES.reduce((sum, s) => sum + (current.counts_by_severity[s] ?? 0), 0)
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Knowledge graph"
        description="Explore drugs, their local brand names, their classes and the potential interactions listed in the sources."
      />

      <div role="note" className="rounded-xl border border-matcha-200 bg-matcha-100/60 px-4 py-3 text-sm font-medium text-matcha-950">
        {NOTE}
      </div>

      <Card>
        <form onSubmit={onSearch} className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="graph-search" className="sr-only">
            Search a drug or a brand name
          </label>
          <input
            id="graph-search"
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search a drug or a brand name, for example metformin"
            className={inputClass}
          />
          <button type="submit" className={buttonClass} disabled={searching}>
            {searching ? "Searching…" : "Search"}
          </button>
        </form>
        {searchError ? (
          <div className="mt-3">
            <ErrorBox message={searchError} />
          </div>
        ) : null}
        {results ? (
          results.length === 0 ? (
            <p className="mt-3 text-sm text-matcha-900/75">No drug found. Try another spelling.</p>
          ) : (
            <ul className="mt-3 flex flex-wrap gap-2">
              {results.map((item) => (
                <li key={item.rxcui}>
                  <button type="button" className={secondaryButtonClass} onClick={() => choose(item)}>
                    {item.name}
                    {item.matched_brands.length > 0 ? ` (brand: ${item.matched_brands.join(", ")})` : ""}
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </Card>

      {selected ? (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card>
                <h2 className="mb-3 text-base font-semibold text-matcha-950">
                  Potential interactions listed for {selected.name}
                </h2>

                <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                  <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <legend className="sr-only">Severities to show</legend>
                    {ALL_SEVERITIES.map((s) => (
                      <label key={s} className="flex items-center gap-2 text-sm text-matcha-950">
                        <input type="checkbox" checked={severities.includes(s)} onChange={() => toggleSeverity(s)} />
                        {SEVERITY_LABEL[s]}
                        {current ? ` (${current.counts_by_severity[s] ?? 0})` : ""}
                      </label>
                    ))}
                  </fieldset>
                  <label className="flex items-center gap-2 text-sm text-matcha-950">
                    Show at most
                    <select
                      value={limit}
                      onChange={(event) => changeLimit(Number(event.target.value))}
                      className="rounded-lg border border-matcha-300 bg-white px-2 py-1 text-sm"
                    >
                      {LIMITS.map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </select>
                  </label>
                  {loadingNeighbours ? <span className="text-sm text-matcha-900/75">Updating…</span> : null}
                </div>

                {neighboursError ? <ErrorBox message={neighboursError} /> : null}

                {current ? (
                  <>
                    <p className="mb-3 text-sm text-matcha-900/75">
                      Showing {current.shown} of {current.matching} partners with the selected severities. In the
                      sources, all severities together: {totalPartners}.
                    </p>
                    {current.truncated ? (
                      <p className="mb-3 text-sm font-semibold text-amber-800">
                        The list is cut off. Show fewer severities or raise the limit to see more.
                      </p>
                    ) : null}
                    {current.neighbours.length === 0 ? (
                      <p className="text-sm text-matcha-950">
                        No potential interaction with the selected severities is listed in the sources for this drug.
                        This does not mean that none exists.
                      </p>
                    ) : (
                      <>
                        <NeighbourGraph
                          center={selected}
                          neighbours={current.neighbours}
                          pickedRxcui={picked?.rxcui ?? null}
                          onPick={setPicked}
                        />
                        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1" aria-label="Legend">
                          {ALL_SEVERITIES.map((s) => (
                            <li key={s} className="flex items-center gap-2 text-xs text-matcha-950">
                              <span
                                aria-hidden="true"
                                className="inline-block w-8"
                                style={{ borderTop: `${SEVERITY_WIDTH[s]}px ${SEVERITY_LINE[s]} ${SEVERITY_COLOR[s]}` }}
                              />
                              {SEVERITY_LABEL[s]}
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-xs text-matcha-900/75">
                          Click a partner to see details. Severity is the label given by the source, not our
                          assessment.
                        </p>
                      </>
                    )}
                  </>
                ) : neighboursError ? null : (
                  <p className="text-sm text-matcha-900/75">Loading…</p>
                )}
              </Card>
            </div>

            <div className="space-y-6">
              <Card>
                <h2 className="mb-2 text-base font-semibold text-matcha-950">{selected.name}: brands and classes</h2>
                {profileError ? <ErrorBox message={profileError} /> : null}
                {currentProfile ? (
                  <div className="space-y-3 text-sm text-matcha-950">
                    <div>
                      <h3 className="font-semibold">Local brand names</h3>
                      {currentProfile.brands.length === 0 ? (
                        <p className="text-matcha-900/75">None listed.</p>
                      ) : (
                        <ul className="list-disc pl-5">
                          {currentProfile.brands.map((brand) => (
                            <li key={brand.name}>{brand.display_name}</li>
                          ))}
                        </ul>
                      )}
                      <p className="mt-1 text-xs text-matcha-900/75">
                        From a local mapping that a pharmacist should verify before real use.
                      </p>
                    </div>
                    <div>
                      <h3 className="font-semibold">Classes</h3>
                      {currentProfile.classes.length === 0 ? (
                        <p className="text-matcha-900/75">No class is listed for this drug.</p>
                      ) : (
                        <ul className="space-y-1">
                          {currentProfile.classes.map((c) => (
                            <li key={`${c.source}-${c.class_id}`}>
                              {c.name}{" "}
                              <span className="text-xs text-matcha-900/75">
                                ({c.class_type ?? "class"}, {c.source.replace("rxclass:", "RxClass ")})
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                ) : profileError ? null : (
                  <p className="text-sm text-matcha-900/75">Loading…</p>
                )}
              </Card>

              {picked ? (
                <Card>
                  <h2 className="mb-2 text-base font-semibold text-matcha-950">
                    {selected.name} and {picked.name}
                  </h2>
                  <p className="text-sm text-matcha-950">
                    {picked.severity_text}. Source: {picked.source}
                    {picked.source_rows && picked.source_rows > 1
                      ? ` (${picked.source_rows} source rows merged, highest severity kept)`
                      : ""}
                    .
                  </p>
                  {relationError ? (
                    <div className="mt-2">
                      <ErrorBox message={relationError} />
                    </div>
                  ) : currentRelation ? (
                    <div className="mt-2 space-y-1 text-sm text-matcha-950">
                      <p>{currentRelation.message}</p>
                      <p>
                        {currentRelation.shared_classes.length === 0
                          ? "No class shared by both drugs is listed in the graph."
                          : `Classes listed for both: ${currentRelation.shared_classes.map((c) => c.name).join(", ")}.`}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-matcha-900/75">Loading…</p>
                  )}
                  <button type="button" className={`${secondaryButtonClass} mt-3`} onClick={() => choose(picked)}>
                    Centre the graph on {picked.name}
                  </button>
                </Card>
              ) : null}
            </div>
          </div>

          {current && current.neighbours.length > 0 ? (
            <Card>
              <h2 className="mb-3 text-base font-semibold text-matcha-950">Listed partners (same data as the graph)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-matcha-950">
                  <thead>
                    <tr className="border-b border-matcha-200 text-xs uppercase tracking-wide text-matcha-900/75">
                      <th className="py-2 pr-4 font-semibold">Drug</th>
                      <th className="py-2 pr-4 font-semibold">Severity (as labelled by the source)</th>
                      <th className="py-2 font-semibold">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {current.neighbours.map((n) => (
                      <tr key={n.rxcui} className={picked?.rxcui === n.rxcui ? "bg-matcha-100" : ""}>
                        <td className="py-1.5 pr-4">
                          <button
                            type="button"
                            className="font-semibold text-matcha-800 hover:underline"
                            onClick={() => setPicked(n)}
                          >
                            {n.name}
                          </button>
                        </td>
                        <td className="py-1.5 pr-4">
                          <Badge tone={SEVERITY_TONE[n.severity]} title={n.severity_text}>
                            {SEVERITY_LABEL[n.severity]}
                          </Badge>
                        </td>
                        <td className="py-1.5">{n.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
        </>
      ) : (
        <Card>
          <p className="text-sm text-matcha-900/75">Search for a drug above, then choose it to see its graph.</p>
        </Card>
      )}
    </div>
  );
}