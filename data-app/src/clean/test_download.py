import socket
import threading
import time
import unittest

import requests

from download import read_json


def serve_slowly(server, body, seconds_between_bytes):
    """Answer one request with the body sent a byte at a time."""
    connection, _ = server.accept()
    with connection:
        connection.recv(65536)
        connection.sendall(f"HTTP/1.1 200 OK\r\nContent-Length: {len(body)}\r\n\r\n".encode())
        try:
            for byte in body:
                connection.sendall(bytes([byte]))
                time.sleep(seconds_between_bytes)
        except OSError:
            pass  # the client gave up


class ReadJsonTest(unittest.TestCase):
    def get(self, body, seconds_between_bytes):
        server = socket.create_server(("127.0.0.1", 0))
        self.addCleanup(server.close)
        threading.Thread(target=serve_slowly, args=(server, body, seconds_between_bytes), daemon=True).start()
        # Each byte arrives well inside the request's own timeout, so that alone never fires.
        resp = requests.get(f"http://127.0.0.1:{server.getsockname()[1]}", timeout=2, stream=True)
        self.addCleanup(resp.close)
        return resp

    def test_a_body_that_arrives_in_pieces_is_parsed(self):
        self.assertEqual(read_json(self.get(b'{"sections": [12345]}', 0.001), seconds=5), {"sections": [12345]})

    def test_a_body_that_keeps_trickling_is_given_up_on(self):
        resp = self.get(b" " * 10_000, 0.05)
        started = time.monotonic()

        with self.assertRaises(requests.Timeout):
            read_json(resp, seconds=0.5)

        self.assertLess(time.monotonic() - started, 3)

    def test_a_body_that_is_not_json_is_a_value_error(self):
        with self.assertRaises(ValueError):
            read_json(self.get(b"<html>", 0), seconds=5)


if __name__ == "__main__":
    unittest.main()
