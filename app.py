from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation, getcontext
from typing import Any, Literal

from flask import Flask, jsonify, render_template, request


getcontext().prec = 28

app = Flask(__name__)


Q2 = Decimal("0.01")


class ValidationError(Exception):
    pass


def _d(value: Any) -> Decimal:
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as e:
        raise ValidationError("Некорректное число.") from e


def _q2(value: Decimal) -> Decimal:
    return value.quantize(Q2, rounding=ROUND_HALF_UP)


def _require_positive(value: Decimal, field_name: str) -> None:
    if value <= 0:
        raise ValidationError(f"{field_name}: должно быть больше нуля.")


def _require_non_negative(value: Decimal, field_name: str) -> None:
    if value < 0:
        raise ValidationError(f"{field_name}: не может быть отрицательным.")


@dataclass(frozen=True)
class CalcInput:
    loan_amount: Decimal
    down_payment_mode: Literal["rub", "percent"]
    down_payment_value: Decimal
    years: int
    annual_rate: Decimal


def parse_payload(payload: dict[str, Any]) -> CalcInput:
    loan_amount = _d(payload.get("loan_amount"))
    down_payment_mode = payload.get("down_payment_mode")
    down_payment_value = _d(payload.get("down_payment_value"))
    years_raw = payload.get("years")
    annual_rate = _d(payload.get("annual_rate"))

    _require_positive(loan_amount, "Сумма кредита")
    _require_non_negative(down_payment_value, "Первоначальный взнос")
    _require_positive(annual_rate, "Процентная ставка")

    if down_payment_mode not in ("rub", "percent"):
        raise ValidationError("Режим первоначального взноса: ожидалось 'rub' или 'percent'.")

    try:
        years = int(years_raw)
    except (TypeError, ValueError) as e:
        raise ValidationError("Срок кредита: некорректное значение.") from e

    if years < 1 or years > 30:
        raise ValidationError("Срок кредита: допустимо 1–30 лет.")

    if annual_rate < Decimal("0"):
        raise ValidationError("Процентная ставка: не может быть отрицательной.")

    if down_payment_mode == "percent":
        if down_payment_value < Decimal("0") or down_payment_value > Decimal("50"):
            raise ValidationError("Первоначальный взнос (%): допустимо 0–50%.")
    else:
        if down_payment_value < Decimal("0") or down_payment_value > Decimal("25000000"):
            raise ValidationError("Первоначальный взнос (₽): допустимо 0–25 000 000.")

    return CalcInput(
        loan_amount=loan_amount,
        down_payment_mode=down_payment_mode,
        down_payment_value=down_payment_value,
        years=years,
        annual_rate=annual_rate,
    )


def annuity_payment(principal: Decimal, annual_rate: Decimal, months: int) -> Decimal:
    if months <= 0:
        raise ValidationError("Срок кредита: некорректное количество месяцев.")
    if principal <= 0:
        raise ValidationError("Сумма кредита после вычета взноса должна быть больше нуля.")

    monthly_rate = (annual_rate / Decimal("100")) / Decimal("12")
    if monthly_rate == 0:
        return _q2(principal / Decimal(months))

    one_plus_i_pow_n = (Decimal("1") + monthly_rate) ** months
    payment = principal * (monthly_rate * one_plus_i_pow_n) / (one_plus_i_pow_n - Decimal("1"))
    return _q2(payment)


@app.get("/")
def index():
    return render_template("index.html")


@app.post("/api/calculate")
def api_calculate():
    try:
        payload = request.get_json(silent=True) or {}
        data = parse_payload(payload)

        if data.down_payment_mode == "percent":
            down_payment_rub = _q2(data.loan_amount * data.down_payment_value / Decimal("100"))
        else:
            down_payment_rub = _q2(data.down_payment_value)

        if down_payment_rub > data.loan_amount:
            raise ValidationError("Первоначальный взнос не может превышать сумму кредита.")

        principal = _q2(data.loan_amount - down_payment_rub)
        _require_positive(principal, "Итоговая сумма кредита")

        months = data.years * 12
        payment = annuity_payment(principal, data.annual_rate, months)
        monthly_rate = (data.annual_rate / Decimal("100")) / Decimal("12")

        balance = principal
        schedule: list[dict[str, Any]] = []
        total_interest = Decimal("0")
        total_paid = Decimal("0")

        for month in range(1, months + 1):
            interest = _q2(balance * monthly_rate) if monthly_rate != 0 else Decimal("0.00")
            principal_part = _q2(payment - interest)

            if month == months:
                principal_part = _q2(balance)
                payment_last = _q2(interest + principal_part)
                payment_for_row = payment_last
            else:
                payment_for_row = payment

            balance = _q2(balance - principal_part)

            total_interest += interest
            total_paid += payment_for_row

            schedule.append(
                {
                    "month": month,
                    "payment": float(payment_for_row),
                    "interest": float(interest),
                    "principal": float(principal_part),
                    "balance": float(balance if balance > Decimal("0") else Decimal("0.00")),
                }
            )

        total_interest = _q2(total_interest)
        total_paid = _q2(total_paid)
        overpayment = _q2(total_paid - principal)
        required_income = _q2(payment * Decimal("2"))

        return jsonify(
            {
                "principal": float(principal),
                "down_payment_rub": float(down_payment_rub),
                "payment": float(payment),
                "months": months,
                "total_paid": float(total_paid),
                "total_interest": float(total_interest),
                "overpayment": float(overpayment),
                "required_income": float(required_income),
                "schedule": schedule,
            }
        )
    except ValidationError as e:
        return jsonify({"error": str(e)}), 400


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
