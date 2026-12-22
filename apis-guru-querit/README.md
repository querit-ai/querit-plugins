# Querit for APIs.guru OpenAPI Directory

[openapi.yaml](openapi.yaml) describes both REST endpoints and their Bearer authentication. Import it into an OpenAPI client and supply the raw Querit key through its HTTP Bearer credential field. Review the examples before running them. Contents may incur per-page charges.

Validate from this directory with Python 3.12:

```sh
python -m pip install openapi-spec-validator==0.9.0 PyYAML
openapi-spec-validator openapi.yaml
python test_spec.py
```

For the [directory form](https://apis.guru/add-api/) use OpenAPI, provider querit.ai and title Querit Search and Contents. After merge, verify that the following source returns the validated YAML publicly before submitting it. The directory periodically refreshes this URL.

```text
https://raw.githubusercontent.com/querit-ai/querit-plugins/main/apis-guru-querit/openapi.yaml
```
