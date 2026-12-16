from pydantic import BaseModel


class GraphDrug(BaseModel):
    rxcui: str
    name: str


class DrugSearchItem(GraphDrug):
    matched_brands: list[str] = []


class DrugSearchResult(BaseModel):
    query: str
    results: list[DrugSearchItem]
    note: str


class Neighbour(GraphDrug):
    severity: str
    severity_text: str
    source: str
    source_rows: int | None = None


class NeighboursResult(BaseModel):
    drug: GraphDrug
    severities_shown: list[str]
    counts_by_severity: dict[str, int]
    matching: int
    shown: int
    truncated: bool
    neighbours: list[Neighbour]
    note: str


class BrandInfo(BaseModel):
    display_name: str
    name: str
    source: str


class ClassInfo(BaseModel):
    class_id: str
    name: str
    class_type: str | None = None
    source: str


class ProfileResult(BaseModel):
    drug: GraphDrug
    brands: list[BrandInfo]
    classes: list[ClassInfo]
    counts_by_severity: dict[str, int]
    note: str


class DirectInteraction(BaseModel):
    severity: str
    severity_text: str
    source: str
    source_rows: int | None = None


class RelationResult(BaseModel):
    drug_a: GraphDrug
    drug_b: GraphDrug
    direct_interaction: DirectInteraction | None
    shared_classes: list[ClassInfo]
    message: str
    note: str


class PathRelation(BaseModel):
    severity: str
    severity_text: str
    source: str


class PathResult(BaseModel):
    start: GraphDrug
    end: GraphDrug
    max_hops: int
    severities_used: list[str]
    found: bool
    hops: int | None = None
    drugs: list[GraphDrug] = []
    relations: list[PathRelation] = []
    message: str
    note: str


class GraphStatus(BaseModel):
    nodes: dict[str, int]
    relationships: dict[str, int]
    source_of_truth: str
    note: str