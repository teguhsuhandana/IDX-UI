export const SQP_V83_RUBRIC = {
 businessQuality:["revenue_growth_recurring_mix_customer_concentration_pricing_power","earnings_quality_core_vs_nonrecurring","business_model_capital_intensity_cyclicality","competitive_position_market_share_brand_distribution_cost_advantage","growth_runway_tam_penetration_capacity"],
 economicMoat:["moat_source_brand_cost_scale_network_switching_distribution_regulatory_resource_technology_ecosystem","moat_durability","pricing_power_or_premium_roic_evidence","moat_destruction_risks"],
 financialStrength:["gross_debt_net_debt_maturity_interest_rate_refinancing","cash_liquidity_buffer","cfo_based_interest_coverage","recession_and_rate_resilience","parent_nci_adjustment_when_material"],
 cashFlowQuality:["cfo_vs_parent_net_income","receivables_inventory_payables_working_capital_bridge","maintenance_vs_growth_capex","free_cash_flow","owner_earnings"],
 profitabilityValueCreation:["gross_operating_net_margin","roe_roic_roa_when_relevant","effective_tax_rate_and_nopat","sourced_wacc_components","eva_and_roic_vs_wacc_consistency"],
 managementGovernance:["capital_allocation_and_retained_earnings_returns","dividend_buyback_acquisition_debt_discipline","related_party_transactions","insider_ownership_and_alignment","minority_shareholder_treatment","governance_and_communication"],
 valuationAttractiveness:["method_eligibility_and_assumptions","bear_base_bull_fair_value","weighted_method_triangulation","mos_vs_confidence_floor","historical_and_peer_context"],
 dividendSustainability:["gross_net_dividend_yield","payout_and_dividend_cagr","dividend_history_and_policy","cfo_and_earnings_coverage","balance_sheet_support_and_debt_funding"],
 risk:["business_financial_cyclical_regulatory_commodity_currency_interest_rate_governance_competition_technology_valuation_liquidity_capital_allocation","probability_impact_permanence","mitigation_and_residual_risk","red_flags_and_invalidation"],
 liquidityPortfolioFit:["adtv_vs_planned_position","bid_ask_spread","free_float_and_trading_restrictions","single_name_sector_concentration","portfolio_role_correlation_and_position_sizing"]
} as const;
export type RubricDimension=keyof typeof SQP_V83_RUBRIC;
export function validateDimensionEvidence(dimension:RubricDimension,items:Record<string,{assessment:string;sourceRefs:string[]}>):{complete:boolean;missing:string[]}{
 const required=SQP_V83_RUBRIC[dimension] as readonly string[];
 const missing=required.filter(k=>!items[k]?.assessment.trim()||!items[k]?.sourceRefs.length);
 return {complete:missing.length===0,missing};
}
