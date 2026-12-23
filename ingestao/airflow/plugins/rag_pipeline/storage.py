from typing import Any

import boto3
from botocore.config import Config

SUPPORTED_EXTENSIONS = (".pdf", ".txt", ".md")


class MinIOStorage:
    def __init__(self, endpoint: str, access_key: str, secret_key: str, bucket: str) -> None:
        self._bucket = bucket
        self._client = boto3.client(
            "s3",
            endpoint_url=endpoint,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name="us-east-1",
            config=Config(s3={"addressing_style": "path"}),
        )

    def create_bucket(self) -> None:
        try:
            self._client.create_bucket(Bucket=self._bucket)
        except self._client.exceptions.BucketAlreadyOwnedByYou:
            pass

    def list_documents(self, tenant_id: str) -> list[dict[str, Any]]:
        prefix = f"{tenant_id}/"
        paginator = self._client.get_paginator("list_objects_v2")
        docs: list[dict[str, Any]] = []

        for page in paginator.paginate(Bucket=self._bucket, Prefix=prefix):
            for obj in page.get("Contents", []):
                key: str = obj["Key"]
                if key.endswith("/") or not key.lower().endswith(SUPPORTED_EXTENSIONS):
                    continue
                docs.append(
                    {
                        "tenant_id": tenant_id,
                        "bucket": self._bucket,
                        "key": key,
                        "filename": key.removeprefix(prefix),
                        "source_uri": f"s3://{self._bucket}/{key}",
                    }
                )
        return docs

    def download_bytes(self, key: str) -> bytes:
        resp = self._client.get_object(Bucket=self._bucket, Key=key)
        return resp["Body"].read()
