import json
import time

import requests

CHUNK_BYTES = 64 * 1024


def read_json(resp: requests.Response, seconds: float):
    """Parse the body of a streamed response, giving up when it has not all arrived within the given seconds.

    A request's timeout only limits each wait for more data, so alone it never stops a server that keeps sending a little.

    :raises requests.Timeout: If the body is still arriving after that long.
    :raises ValueError: If the body is not JSON.
    """
    deadline = time.monotonic() + seconds
    body = bytearray()
    # read1 returns what has arrived so far; iter_content would wait for a full chunk.
    while chunk := resp.raw.read1(CHUNK_BYTES, decode_content=True):
        body += chunk
        if time.monotonic() > deadline:
            raise requests.Timeout(f"{resp.url} was still answering after {seconds} seconds")
    return json.loads(body)
