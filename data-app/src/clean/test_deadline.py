import socket
import threading
import time
import unittest

import requests

from deadline import finish_within


def trickle(server, head, body, seconds_between_bytes):
    """Answer one request a byte at a time."""
    connection, _ = server.accept()
    with connection:
        connection.recv(65536)
        try:
            for byte in head + body:
                connection.sendall(bytes([byte]))
                time.sleep(seconds_between_bytes)
        except OSError:
            pass  # the client gave up


class FinishWithinTest(unittest.TestCase):
    def get(self, head, body, seconds_between_bytes, seconds):
        server = socket.create_server(("127.0.0.1", 0))
        self.addCleanup(server.close)
        threading.Thread(target=trickle, args=(server, head, body, seconds_between_bytes), daemon=True).start()
        url = f"http://127.0.0.1:{server.getsockname()[1]}"
        # Each byte arrives well inside the request's own timeout, so that alone never fires.
        return finish_within(seconds, lambda: requests.get(url, timeout=2))

    def assert_given_up_on(self, head, body):
        started = time.monotonic()

        with self.assertRaises(requests.Timeout):
            self.get(head, body, 0.05, seconds=0.5)

        self.assertLess(time.monotonic() - started, 3)

    def test_an_answer_that_arrives_in_pieces_is_returned(self):
        resp = self.get(b"HTTP/1.1 200 OK\r\nContent-Length: 21\r\n\r\n", b'{"sections": [12345]}', 0.001, seconds=5)

        self.assertEqual(resp.json(), {"sections": [12345]})

    def test_a_body_that_keeps_trickling_is_given_up_on(self):
        self.assert_given_up_on(b"HTTP/1.1 200 OK\r\nContent-Length: 10000\r\n\r\n", b" " * 10_000)

    def test_headers_that_keep_trickling_are_given_up_on(self):
        self.assert_given_up_on(b"HTTP/1.1 200 OK\r\nX-Padding: " + b"a" * 10_000, b"")

    def test_a_failed_request_raises_its_own_error(self):
        with self.assertRaises(requests.ConnectionError):
            self.get(b"", b"", 0, seconds=5)


if __name__ == "__main__":
    unittest.main()
