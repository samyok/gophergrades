import threading
from concurrent.futures import Future, TimeoutError as StillRunning

import requests


def finish_within(seconds: float, request):
    """Run a request and return its answer, giving up when it has not finished within the given seconds.

    A request's own timeout only limits each wait for more data, so alone it never stops a server that keeps sending
    a little. The abandoned request is left on a daemon thread, which does not keep the import from exiting.

    :raises requests.Timeout: If the request is still running after that long.
    """
    outcome = Future()

    def run():
        try:
            outcome.set_result(request())
        except BaseException as error:
            outcome.set_exception(error)

    threading.Thread(target=run, daemon=True).start()
    try:
        return outcome.result(seconds)
    except StillRunning:
        raise requests.Timeout(f"The request had not finished after {seconds} seconds") from None
