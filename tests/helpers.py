import time

async def measure_average_duration(coro_factory, repetitions):
    counter = 0
    duration = 0
    while counter < repetitions:
        try:
            start = time.perf_counter()
            await coro_factory()
        except Exception:
            pass
        finally:
            end = time.perf_counter()
            counter+=1
        duration += end - start
    return duration / counter 