"""Explainable patient matching engine for duplicate prevention.

Rules:
- NEVER auto-merges records; always flags candidates with `requires_staff_review=True`.
- NEVER matches on bare numeric identifier alone (e.g. '1590' will NOT match 'GAN-1590' or 'BAM-1590').
- Every returned candidate includes clear human-readable `reasons`.
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher
from typing import Any, Dict, List, Optional

from backend.region_id import parse_regional_identifier


def _norm(val: Any) -> str:
    return re.sub(r"\s+", " ", str(val or "").strip().lower())


def _name_similarity(a: str, b: str) -> float:
    na, nb = _norm(a), _norm(b)
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    seq = SequenceMatcher(None, na, nb).ratio()
    ta, tb = set(na.split()), set(nb.split())
    jaccard = len(ta & tb) / len(ta | tb) if (ta and tb) else 0.0
    return round(max(seq, 0.5 * seq + 0.5 * jaccard), 4)


def match_patients(
    query: Dict[str, Any],
    candidates: List[Dict[str, Any]],
    threshold: float = 0.45,
    limit: int = 10,
) -> Dict[str, Any]:
    """Rank candidate patient records against a registration/search query."""
    q_name = str(query.get("name") or "").strip()
    q_dob = _norm(query.get("dob"))
    q_gender = _norm(query.get("gender"))
    q_village = _norm(query.get("village"))
    q_mobile = re.sub(r"\D", "", str(query.get("mobile") or ""))
    q_aadhaar_hmac = _norm(query.get("aadhaar_hmac"))
    q_id_raw = str(query.get("regional_id") or query.get("patient_id") or "").strip()

    warnings: List[str] = []
    parsed_q_id: Optional[Dict[str, Any]] = None
    if q_id_raw:
        parsed_q_id = parse_regional_identifier(q_id_raw)
        if not parsed_q_id["valid"]:
            warnings.append(parsed_q_id["error"])
            parsed_q_id = None

    matches: List[Dict[str, Any]] = []
    for cand in candidates:
        reasons: List[str] = []
        score = 0.0
        exact_hit = False

        # 1. Exact regional identifier match (requires full PREFIX-NUMBER)
        cand_id_raw = str(cand.get("emr_identifier") or cand.get("patient_id") or "").strip()
        if parsed_q_id and cand_id_raw:
            parsed_c_id = parse_regional_identifier(cand_id_raw)
            if parsed_c_id["valid"] and parsed_c_id["full_identifier"] == parsed_q_id["full_identifier"]:
                score = 1.0
                exact_hit = True
                reasons.append(f"Exact regional ID match: {parsed_c_id['full_identifier']} ({parsed_c_id['centre_name']})")

        # 2. Exact Aadhaar HMAC match
        cand_hmac = _norm(cand.get("aadhaar_hmac"))
        if q_aadhaar_hmac and cand_hmac and q_aadhaar_hmac == cand_hmac:
            score = max(score, 1.0)
            exact_hit = True
            reasons.append("Exact Aadhaar verification hash match")

        # 3. Fuzzy demographic matching
        if not exact_hit:
            sim = _name_similarity(q_name, str(cand.get("name") or ""))
            if sim >= 0.72:
                score += sim * 0.50
                reasons.append(f"Name similarity: {round(sim * 100)}%")
            elif sim >= 0.55:
                score += sim * 0.25
                reasons.append(f"Partial name similarity: {round(sim * 100)}%")

            cand_dob = _norm(cand.get("dob"))
            if q_dob and cand_dob and q_dob == cand_dob:
                score += 0.22
                reasons.append(f"Same date of birth: {cand.get('dob')}")

            cand_gender = _norm(cand.get("gender"))
            if q_gender and cand_gender and q_gender == cand_gender:
                score += 0.08
                reasons.append(f"Same gender: {cand.get('gender')}")

            cand_village = _norm(cand.get("village"))
            if q_village and cand_village:
                vsim = SequenceMatcher(None, q_village, cand_village).ratio()
                if vsim >= 0.8:
                    score += 0.12
                    reasons.append(f"Same/similar village: {cand.get('village')}")

            cand_mobile = re.sub(r"\D", "", str(cand.get("mobile") or ""))
            if len(q_mobile) == 10 and cand_mobile == q_mobile:
                score += 0.18
                reasons.append(f"Shared mobile number: {cand_mobile}")

        final_score = round(min(1.0, score), 3)
        if reasons and final_score >= threshold:
            level = "exact" if exact_hit else ("high" if final_score >= 0.78 else "possible")
            matches.append({
                "patient_id": cand.get("patient_id"),
                "emr_identifier": cand.get("emr_identifier"),
                "originating_centre": cand.get("originating_centre"),
                "name": cand.get("name"),
                "dob": cand.get("dob"),
                "age": cand.get("age"),
                "gender": cand.get("gender"),
                "village": cand.get("village"),
                "mobile": cand.get("mobile"),
                "aadhaar_last4": cand.get("aadhaar_last4"),
                "score": final_score,
                "confidence_level": level,
                "reasons": reasons,
                "requires_staff_review": True,
            })

    matches.sort(key=lambda m: m["score"], reverse=True)
    return {
        "total_matches": len(matches[:limit]),
        "requires_staff_review": len(matches) > 0,
        "matches": matches[:limit],
        "warnings": warnings,
    }
