"""
Pill image recognition (cahier 6.1). Images below are drawn by the tests; NDCs and names are fixtures.

The real model is replaced by a fake that maps an image to its mean colour, so these tests are fast,
deterministic and need no download. The real model is measured by scripts/eval_pill_recognition.py.
"""
import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.main import app
from app.models.pill_image import PillReferenceImage
from app.routers import pill_recognition as router_module
from app.services import pill_recognition, rxnav
from app.services.pill_preprocess import crop_rxnav_layout, is_rxnav_layout, localize_pill, prepare_reference, split_faces
from scripts.eval_pill_recognition import ranking_metrics
from test_api import login, make_user

GREY = (128, 128, 128)


def photo(size=(800, 600), pill_box=(500, 350, 620, 410), pill_colour=(240, 240, 240), extra=None) -> Image.Image:
    image = Image.new("RGB", size, GREY)
    draw = ImageDraw.Draw(image)
    if pill_box:
        draw.ellipse(pill_box, fill=pill_colour)
    if extra:
        draw.rectangle(extra, fill=(20, 20, 20))
    return image


def jpeg(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    image.save(buf, "JPEG", quality=95)
    return buf.getvalue()


# --- preprocessing ----------------------------------------------------------------------------------------

def test_small_off_centre_pill_is_located_and_cropped_square():
    result = localize_pill(photo())
    assert result.localized
    left, top, right, bottom = result.box
    assert left <= 500 and top <= 350 and right >= 620 and bottom >= 410  # the whole pill is inside
    assert abs(result.image.width - result.image.height) <= 1  # square
    assert result.image.width < 400  # much smaller than the photo: the pill now fills the crop


def test_dark_region_touching_the_border_is_ignored():
    # A dark band along the right edge (table, paper corner) must not pull the box towards it.
    result = localize_pill(photo(extra=(760, 0, 799, 599)))
    assert result.localized
    assert result.box[2] < 760


def test_plain_image_is_not_localized_and_kept_whole():
    image = photo(pill_box=None)
    result = localize_pill(image)
    assert not result.localized and result.box is None
    assert result.image.size == image.size


def test_rxnav_layout_loses_ruler_and_caption():
    layout = Image.new("RGB", (1024, 896), GREY)
    assert is_rxnav_layout(layout) and not is_rxnav_layout(photo())
    assert crop_rxnav_layout(layout).size == (962, 712)
    # A reference image with the caption bar: the caption must not decide the crop.
    draw = ImageDraw.Draw(layout)
    draw.rectangle((0, 770, 1023, 895), fill=(30, 60, 150))  # caption bar
    draw.ellipse((400, 250, 700, 450), fill=(240, 240, 240))  # the pill
    prepared = prepare_reference(layout)
    assert prepared.localized
    assert prepared.box[3] <= 712


# --- ranking metrics used by the evaluation ---------------------------------------------------------------

def test_ranking_metrics():
    relevant = np.array([False, True, False, True])
    m = ranking_metrics(np.array([0, 1, 2, 3]), relevant)
    assert m["rank"] == 2 and m["top1"] == 0.0 and m["top5"] == 1.0 and m["rr"] == 0.5
    assert m["ap"] == pytest.approx((1 / 2 + 2 / 4) / 2)
def test_ranking_metrics_rejects_a_2d_relevance_matrix():
    # A 2-D matrix once made every rank equal 2; it must now fail loudly.
    with pytest.raises(AssertionError):
        ranking_metrics(np.array([0, 1]), np.array([[False, True], [True, True]]))

# --- RxNav NDC link ---------------------------------------------------------------------------------------

def test_ndc_status_uses_current_concept_or_history(monkeypatch):
    answers = {
        "/ndcstatus.json": {"ndcStatus": {"status": "ACTIVE", "rxcui": "T-1", "conceptName": "test drug 10 MG"}},
    }
    monkeypatch.setattr(rxnav, "_get", lambda path, params=None: answers[path])
    assert rxnav.ndc_status("00000000001") == ("T-1", "test drug 10 MG", "ACTIVE")

    answers["/ndcstatus.json"] = {"ndcStatus": {"status": "OBSOLETE", "rxcui": "", "conceptName": "",
                                                "ndcHistory": [{"activeRxcui": "T-2"}]}}
    answers["/rxcui/T-2/properties.json"] = {"properties": {"rxcui": "T-2", "name": "old drug 5 MG", "tty": "SCD"}}
    assert rxnav.ndc_status("00000000002") == ("T-2", "old drug 5 MG", "OBSOLETE")

    answers["/ndcstatus.json"] = {"ndcStatus": {"status": "UNKNOWN"}}
    assert rxnav.ndc_status("00000000003") == (None, None, "UNKNOWN")


# --- API with a fake model --------------------------------------------------------------------------------

EMBED_DIM = 384  # the column is vector(384): the fake model must return the same size as DINOv2-small


def fake_embed(images):
    """Mean colour of each image as a unit vector, zero-padded to the real embedding size.

    Padding with zeros leaves cosine similarity unchanged, so rankings match the 3-d colour space.
    Stands in for the real model."""
    out = []
    for image in images:
        v = np.asarray(image.convert("RGB"), dtype=np.float64).reshape(-1, 3).mean(axis=0) + 1.0
        v = v / np.linalg.norm(v)
        out.append(np.pad(v, (0, EMBED_DIM - v.size)).tolist())
    return out


@pytest.fixture
def client(db, monkeypatch, tmp_path):
    monkeypatch.setattr(pill_recognition, "embed", fake_embed)
    monkeypatch.setattr(router_module, "IMAGE_ROOT", tmp_path)
    return TestClient(app)


def seed(db, tmp_path):
    colours = {"red pill": (230, 30, 30), "white pill": (240, 240, 240), "blue pill": (30, 30, 230)}
    rows = []
    for i, (name, colour) in enumerate(colours.items()):
        image = photo(pill_colour=colour)
        (tmp_path / "reference").mkdir(exist_ok=True)
        image.save(tmp_path / f"reference/{i}.jpg")
        rows.append(PillReferenceImage(
            ndc11=f"0000000000{i}", part=1, product_code=f"000000000", name=name, rxcui=f"T-{i}",
            rxnorm_name=f"{name} 10 MG", image_path=f"reference/{i}.jpg", c3pi_path=f"disc/{i}.jpg",
            model=pill_recognition.MODEL_NAME, embedding=fake_embed([localize_pill(image).image])[0],
            source="import:c3pi",
        ))
    db.add_all(rows)
    db.commit()
    return rows


def upload(client, headers, data, content_type="image/jpeg", **params):
    return client.post("/pill-recognition/search", files={"file": ("pill.jpg", data, content_type)},
                       params=params, headers=headers)


def test_search_ranks_possible_matches_and_carries_its_limits(client, db, tmp_path):
    seed(db, tmp_path)
    headers = login(client, make_user(db, "pharmacist").email)
    # A different photo of a red pill: other size and position, same colour.
    r = upload(client, headers, jpeg(photo(size=(1000, 700), pill_box=(100, 100, 260, 190), pill_colour=(225, 35, 35))))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "ok" and body["localized"] is True and body["localization_note"] is None
    assert body["evidence_type"] == "model_prediction"
    assert "not an identification" in body["statement"] and body["limits"]
    assert [m["name"] for m in body["matches"]][0] == "red pill"
    sims = [m["similarity"] for m in body["matches"]]
    assert sims == sorted(sims, reverse=True) and all(0 <= s <= 1 for s in sims)
    assert body["reference_count"] == 3
    assert len(upload(client, headers, jpeg(photo()), k=1).json()["matches"]) == 1


def test_whole_image_used_when_the_pill_is_not_found(client, db, tmp_path):
    seed(db, tmp_path)
    headers = login(client, make_user(db, "pharmacist").email)
    body = upload(client, headers, jpeg(photo(pill_box=None))).json()
    assert body["localized"] is False and body["localization_note"]


def test_empty_reference_base(client, db):
    headers = login(client, make_user(db, "pharmacist").email)
    body = upload(client, headers, jpeg(photo())).json()
    assert body["status"] == "no_reference_base" and body["matches"] == []


def test_upload_validation(client, db, tmp_path):
    seed(db, tmp_path)
    headers = login(client, make_user(db, "pharmacist").email)
    assert upload(client, headers, b"not an image").status_code == 400
    assert upload(client, headers, b"").status_code == 400
    assert upload(client, headers, jpeg(photo()), content_type="image/gif").status_code == 415
    gif = io.BytesIO()
    photo().save(gif, "GIF")
    assert upload(client, headers, gif.getvalue()).status_code == 400  # claims JPEG, is a GIF
    assert upload(client, headers, jpeg(photo()), k=0).status_code == 422
    assert upload(client, headers, jpeg(photo()), k=11).status_code == 422


def test_model_unavailable_gives_503(client, db, tmp_path, monkeypatch):
    seed(db, tmp_path)

    def broken(images):
        raise pill_recognition.ModelUnavailable("The image model could not be loaded: OSError")

    monkeypatch.setattr(pill_recognition, "embed", broken)
    headers = login(client, make_user(db, "pharmacist").email)
    assert upload(client, headers, jpeg(photo())).status_code == 503


def test_roles(client, db, tmp_path):
    rows = seed(db, tmp_path)
    image_path = f"/pill-recognition/references/{rows[0].id}/image"
    assert client.get("/pill-recognition/status").status_code in (401, 403)
    assert client.get(image_path).status_code in (401, 403)
    researcher = login(client, make_user(db, "researcher").email)
    assert client.get("/pill-recognition/status", headers=researcher).status_code == 403
    assert upload(client, researcher, jpeg(photo())).status_code == 403
    admin = login(client, make_user(db, "administrator").email)
    assert client.get("/pill-recognition/status", headers=admin).json()["reference_count"] == 3


def test_reference_image_is_served_and_paths_stay_inside_the_folder(client, db, tmp_path):
    rows = seed(db, tmp_path)
    headers = login(client, make_user(db, "pharmacist").email)
    r = client.get(f"/pill-recognition/references/{rows[0].id}/image", headers=headers)
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    assert client.get("/pill-recognition/references/999999/image", headers=headers).status_code == 404
    rows[1].image_path = "../outside.jpg"
    (tmp_path.parent / "outside.jpg").write_bytes(jpeg(photo()))
    db.commit()
    assert client.get(f"/pill-recognition/references/{rows[1].id}/image", headers=headers).status_code == 404
# --- reference face splitting -----------------------------------------------------------------------------

def rxnav_with_faces(faces) -> Image.Image:
    """A synthetic RxNav-layout reference: grey photo area, ruler on the left and bottom, caption bar."""
    image = Image.new("RGB", (1024, 896), (128, 128, 132))
    draw = ImageDraw.Draw(image)
    draw.line((55, 0, 55, 712), fill=(200, 200, 200), width=2)
    for y in range(0, 712, 20):
        draw.line((45, y, 55, y), fill=(200, 200, 200), width=2)
    draw.line((62, 690, 1024, 690), fill=(200, 200, 200), width=2)
    for x in range(62, 1024, 24):
        draw.line((x, 680, x, 690), fill=(200, 200, 200), width=2)
    draw.rectangle((0, 770, 1023, 895), fill=(30, 60, 150))
    for box, colour in faces:
        draw.ellipse(box, fill=colour)
    return image


def ruler_pixels(image: Image.Image) -> int:
    return int((np.abs(np.asarray(image.convert("RGB")).astype(int) - 200) < 6).all(axis=2).sum())


def test_split_faces_gives_one_square_crop_per_face_without_ruler():
    image = rxnav_with_faces([((120, 150, 450, 520), (230, 60, 60)), ((520, 150, 850, 520), (230, 70, 70))])
    faces = split_faces(image)
    assert len(faces) == 2
    for face in faces:
        assert abs(face.width - face.height) <= 1 and face.width < 700
        assert ruler_pixels(face) == 0

    stacked = split_faces(rxnav_with_faces([((300, 40, 760, 300), (60, 60, 230)), ((300, 360, 760, 640), (70, 70, 230))]))
    assert len(stacked) == 2


def test_split_faces_falls_back_to_the_ruler_cropped_image():
    zoomed = split_faces(rxnav_with_faces([((80, 20, 1020, 690), (240, 240, 240))]))  # one pill fills the photo
    empty = split_faces(rxnav_with_faces([]))
    for views in (zoomed, empty):
        assert len(views) == 1 and views[0].size == (962, 712)
def test_split_faces_separates_two_faces_that_touch():
    side = rxnav_with_faces([((60, 120, 487, 560), (230, 60, 60)), ((493, 120, 940, 560), (225, 70, 70))])
    faces = split_faces(side)
    assert len(faces) == 2
    assert all(abs(f.width - f.height) <= 1 and ruler_pixels(f) == 0 for f in faces)
    stacked = rxnav_with_faces([((250, 30, 780, 327), (60, 60, 230)), ((250, 333, 780, 640), (70, 70, 225))])
    assert len(split_faces(stacked)) == 2  # the square crop of a tall face may keep a strip of the bottom ruler


def test_a_single_pill_is_not_split():
    assert len(split_faces(rxnav_with_faces([((300, 100, 760, 600), (230, 60, 60))]))) == 1