package com.crescentcafe.app.core

object Money {
    /** 45000 -> "₹450", 45050 -> "₹450.50". Integer maths only, so there is no floating-point rounding. */
    fun rupees(paise: Long): String {
        val sign = if (paise < 0) "-" else ""
        val a = Math.abs(paise)
        val whole = a / 100
        val frac = (a % 100).toInt()
        return "$sign₹$whole" + if (frac == 0) "" else "." + frac.toString().padStart(2, '0')
    }
}
