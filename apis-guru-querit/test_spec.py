"""Validate wire examples and invalid inputs against OpenAPI 3.0 schemas."""
from pathlib import Path

import yaml
from openapi_schema_validator import OAS30Validator
from openapi_spec_validator import validate

spec = yaml.safe_load(Path("openapi.yaml").read_text())
validate(spec)


def check(model, payload, valid=True):
    schema = {"components": spec["components"], "$ref": "#/components/schemas/" + model}
    errors = list(OAS30Validator(schema).iter_errors(payload))
    assert (not errors) == valid, (model, payload, errors)


for operation in ("Search", "Contents"):
    request = spec["paths"]["/v1/" + operation.lower()]["post"]["requestBody"]
    check(operation + "Request", request["content"]["application/json"]["example"])
    check(operation + "Request", {}, False)

check("SearchRequest", {"query": "q", "highlights": True, "contentMaxChars": None})
check("SearchRequest", {"query": "q", "filters": {"vertical": "code"},
                        "rank": {"preference": "freshness"}}, False)
check("SearchRequest", {"query": "q", "highlights": {"maxCharacters": 99}}, False)
check("SearchResponse", {"error_code": 200, "results": {"result": [{}]}})
for urls in ([], ["ftp://example.org"], ["https://example.org"] * 11):
    check("ContentsRequest", {"urls": urls}, False)
check("ContentsRequest", {"urls": ["https://example.org"], "highlights": True}, False)
check("ContentsResponse", {"error_code": 200, "statuses": [{"status": "failed"},
                           {"id": "b", "status": "success"}],
                           "results": [{"id": "b", "url": "https://example.org", "content": "ok"}]})
print("OpenAPI and wire examples passed")
