import math
from collections.abc import Iterable, Sequence


def precision(retrieved: Iterable[str], relevant: set[str]) -> float:
    values = list(retrieved)
    return sum(item in relevant for item in values) / len(values) if values else 0.0


def recall(retrieved: Iterable[str], relevant: set[str]) -> float:
    values = list(retrieved)
    return sum(item in relevant for item in values) / len(relevant) if relevant else 0.0


def f1(precision_value: float, recall_value: float) -> float:
    return 2 * precision_value * recall_value / (precision_value + recall_value) if precision_value + recall_value else 0.0


def accuracy(predicted: Iterable[str], expected: Iterable[str]) -> float:
    predicted_values, expected_values = list(predicted), list(expected)
    return sum(left == right for left, right in zip(predicted_values, expected_values)) / len(expected_values) if expected_values else 0.0


def average_precision(retrieved: Sequence[str], relevant: set[str]) -> float:
    if not relevant:
        return 0.0
    hits = 0
    total = 0.0
    for index, item in enumerate(retrieved, 1):
        if item in relevant:
            hits += 1
            total += hits / index
    return total / len(relevant)


def ndcg(retrieved: Sequence[str], relevant: set[str], k: int | None = None) -> float:
    values = list(retrieved[:k] if k else retrieved)
    dcg = sum((1 if item in relevant else 0) / math.log2(index + 2) for index, item in enumerate(values))
    ideal = sum(1 / math.log2(index + 2) for index in range(min(len(relevant), len(values))))
    return dcg / ideal if ideal else 0.0


def mrr(retrieved: Sequence[str], relevant: set[str]) -> float:
    return next((1 / index for index, item in enumerate(retrieved, 1) if item in relevant), 0.0)
