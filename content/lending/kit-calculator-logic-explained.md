---
title: "How the calculators work: the logic, step by step"
category: lending
slug: kit-calculator-logic-explained
order: 61
summary: "A plain-language walk through the calculation engine behind the mortgage calculators: how rules are picked, how the maximum loan is found, how payments, costs and refinancing are worked out, what is not modelled, and how it is tested."
tags: [calculator, logic, affordability, amortisation, stress test, design kit, testing]
countries: [ALL]
asOf: 2026-11
confidence: high
---

## In one minute

- One calculation engine serves every country. The country-specific part is **data**, not code: each country's rules are a JSON file (ratios, loan-to-value tiers, tenure, rates, taxes, fees) with a source and a "law, regulator rule, government scheme or bank practice" label on each rule.
- The engine answers four questions: how much can I borrow, what will it cost each month, what do I pay up front, and does refinancing pay off. It also converts flat rates to effective rates.
- For every answer it names the **binding limit** (loan-to-value, an income ratio, the loan length, or the cash available) and writes the sum out in words.
- All sums are standard finance maths and are covered by automated tests. The numbers in this page are worked examples from the engine, labelled **Illustrative**.
- It does not model everything. Retirement-fund rules, tax reliefs, credit scores and lender-specific policy are outside it, and each country's rules page lists what is special there.

## How a rule is picked

Rules in the data carry a `when` selector: home type tags (public, private, apartment, landed, new, resale, off-plan), residency (citizen, permanent resident, foreigner), existing loans, homes owned, price, age, first home and purpose. A missing key means "anyone".

- **Loan-to-value tiers, tenure rules and cost variants:** the engine takes the **first** one whose selector matches. The research files are written from most specific to least specific so the right one wins.
- **Income ratios:** **every** matching ratio is checked. The smallest loan any of them allows is the answer.
- If nothing matches, the calculator says so rather than guessing.

## Step 1: how much income counts

Each ratio says how much of each income type the lender recognises. A typical pattern is that fixed salary counts in full and variable income or rent counts at a lower share, such as 70%. The engine adds up

recognised income = fixed × its share + variable × its share + rental × its share.

## Step 2: how much may go to the mortgage

The ratio limit times recognised income is the most that may go to debt payments. Then:

- If the ratio counts **all** debts (a total-debt ratio), the borrower's existing monthly debts are taken off first.
- If it counts **only the home loan** (a mortgage-servicing ratio), nothing is taken off.

> **Estimate:** **Illustrative:** recognised income of 9,000, a 55% all-debt limit and 500 of other debts leave 0.55 × 9,000 − 500 = **4,450** a month for the mortgage.

## Step 3: what loan that payment supports (the stress test)

The engine turns the monthly room back into a loan size by running the payment formula backwards: loan = payment × (1 − (1 + r)^−n) ÷ r, with r the monthly rate and n the number of months.

The rate used is the higher of the rule's **stress rate** (or, where the rule is only lender practice, the typical stress rate) and the rate on the chosen loan package. This models the way lenders test affordability at a higher rate than today's.

> **Estimate:** **Illustrative:** 4,450 a month at a 4% test rate over 25 years supports about **843,064**. At 3.5% the real payment on that loan would be about 4,221, so the test leaves a cushion.

## Step 4: the loan-to-value cap and the down payment

The cap, as a share of the price, sets another maximum. If the loan is longer than the standard maximum and the rule has a lower cap for stretched loans, the lower cap is used. The down payment is the price minus the loan, and some rules also require part of it in cash.

> **Estimate:** **Illustrative:** a 75% cap on 800,000 allows 600,000 and needs 200,000 down. With the income limit above (843,064) the cap binds, so the calculator reports "limited by loan-to-value".

## Step 5: loan length and age

The longest allowed loan is the smallest of the rule's maximum tenure (or its stretch maximum when the borrower asks for more) and the maximum age at the end of the loan minus the borrower's age. If a longer loan is requested, the calculator shortens it and says why.

## Step 6: the rate path and the monthly payment

A loan package is a list of phases, such as "2 years fixed at 2.6%, then a benchmark plus 0.55%". Floating phases use the latest benchmark in the data. Fixed phases keep the payment steady while floating phases move with the market, the trade-off that consumer regulators describe.[^1] The schedule runs month by month, charges interest on the balance, and **re-sets the instalment whenever the rate changes**, keeping the end date fixed. Extra monthly repayments reduce the balance and shorten the loan. The engine supports equal payments, falling payments (equal principal), interest-only periods and flat-rate loans.

> **Estimate:** **Illustrative:** 500,000 over 25 years at 2.6% for two years then 3.6% starts at 2,268.35 a month and re-sets to 2,510.98.

## Step 7: costs at purchase

Each cost has a base (the price, the loan, a fixed sum) and one or more variants chosen by the selector. A cost can be:

- **flat:** a share of the base;
- **progressive:** bands taxed at their own rates, with each slice charged only at its band's rate;
- **fixed:** a set amount;
- **a range:** fees quoted from low to high, shown at their midpoint with the range visible.

Any cost can have a cap, a minimum and an allowance deducted before the rate is applied. Costs the seller pays are listed but not added to the buyer's cash need. **Cash needed now** is the down payment plus the buyer's costs, compared with savings.

> **Estimate:** **Illustrative:** bands of 1% to 180,000, 2% to 360,000 and 3% to 1,000,000 give 1,800 + 3,600 + 19,200 = **24,600** on a price of 1,000,000.

## Step 8: how high a price could I look at

The calculator searches for the highest price at which income rules, the loan-to-value cap and the cash available (down payment plus costs) all hold at the same time.

## Step 9: what if rates rise

The rate stress adds one or two percentage points to the **floating** phases only. Fixed phases are unchanged. This shows the first and the latest payment and the total interest under each case.

## Refinancing and the flat-rate converter

- **Refinance:** the engine compares the payment on the same balance and remaining term at the old and the new rate, divides the net switching cost (fees plus penalty minus any cashback) by the monthly saving to get the break-even in months, and reports the saving over the remaining years after costs.
- **Flat to effective:** it finds the yearly reducing-balance rate that gives the same level payment as the flat-rate loan.

> **Estimate:** **Illustrative:** a balance of 500,000 with 20 years left, from 4% to 3% with 2,500 of costs and 500 cashback, saves about 257 a month and breaks even in about 8 months. A flat 3% for 5 years is about 5.64% effective.

## What the calculators do not do

- They do not check credit history, employment, the property's condition or a lender's own policy. They are not an approval.
- They use one rate and one benchmark value; the real floating rate moves.
- They do not model interest rests other than monthly, interest added to the loan, loan insurance premiums financed into the loan, or promotional offers that change by loan size.
- They do not apply retirement-fund usage, income-tax reliefs or capital-gains-type taxes unless a country's cost list includes them. Each country's rules page and the "rules used" panel list the special cases.
- Estimated fees quoted as ranges are shown at the midpoint; the range is displayed.

## How it is tested

The engine is a plain script with no screen code, so it can be tested on its own. The tests check, among others, that:

- an annuity loan repays to exactly zero and the interest equals total payments minus the loan;
- the payment formula and its inverse agree;
- equal-principal interest equals the closed-form sum;
- the instalment re-sets correctly at a rate change;
- extra repayments shorten the loan;
- a progressive duty gives the worked totals;
- the "first match wins" rules, the "every ratio applies" rule and the age and tenure caps behave as described;
- seller-paid costs are excluded, and caps and minimums are applied.

Country data is checked by a validator before a build: ratios must be between 0 and 1, every rule needs a source and a label, and rate phases must refer to a real benchmark.

## What to do when a rule changes

1. Change the number in that country's rules file and its source and date.
2. Run the validator and the tests.
3. Re-check the worked examples on the country's pages.
4. Update the "as of" date shown on the calculator.

## Design implications

- **Inference:** show the binding limit in plain words, not only the answer. People accept a "no" when they can see which rule said it.
- **Inference:** show payments at today's rate and at +1 and +2 points by default. Lenders stress-test; the customer should see the same.
- **Inference:** label every rule as law, regulator rule, government scheme or bank practice. It tells the user how firm the number is and tells the team what to monitor.
- **Inference:** keep rules in data with a source and an as-of date, not in code. A rule change then needs a data edit and a test, not a release.

## What most people miss

- **The engine never needs to know a country.** Singapore's 55% total-debt rule and a Malaysian bank's debt-service ratio are both "a share of recognised income, tested at a stress rate". Only the numbers and labels differ.
- **The stress rate is the quiet driver.** A higher test rate shrinks the loan more than the headline ratio does.
- **First match wins is a design choice with a cost.** The data must be ordered from specific to general, and the validator cannot check the order.

## Questions this page answers

- How do the mortgage calculators work?
- How is the maximum loan calculated?
- What is a stress test in a mortgage calculator?
- Which limit decides how much I can borrow?
- How is the monthly payment worked out when the rate changes?
- How are stamp duties and fees calculated in the calculator?
- How is the refinancing break-even worked out?
- What do the calculators leave out?
- How are the calculators tested?

[^1]: U.S. Consumer Financial Protection Bureau — Understand the different kinds of loans available (fixed versus adjustable rates; loan term), accessed 2026-11-03. https://www.consumerfinance.gov/owning-a-home/explore/understand-the-different-kinds-of-loans-available/
