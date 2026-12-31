export const SECTOR_REQUIRED_METRICS = {
 BANK:["nim_pct","casa_pct","cost_of_credit_pct","ldr_pct","car_pct","roe_pct","npl_gross_pct","npl_net_pct","npl_coverage_pct","loan_growth_pct","deposit_growth_pct","cost_of_fund_pct"],
 PLANTATION:["planted_area_ha","mature_area_ha","production_tonnes","yield_ton_per_ha","cpo_price","oil_extraction_rate_pct","age_profile","replanting_area_ha","cost_per_ha","net_debt"],
 COMMODITY:["normalized_price","production_volume","cash_cost_per_unit","reserve_life_years","strip_ratio","contracted_sales_pct","net_debt"],
 CONSUMER_FMCG:["sssg_pct","brand_portfolio_evidence","distribution_reach","gross_margin_pct","raw_material_exposure_pct","working_capital_days","advertising_spend"],
 RETAIL:["sssg_pct","sales_per_sqm","inventory_turnover","inventory_aging","gross_margin_pct","store_payback_years","lease_cost"],
 TELECOM:["arpu","subscriber_growth_pct","churn_pct","capex_to_revenue_pct","spectrum_license_cost","tower_ownership_mix","ebitda_margin_pct"],
 CONGLOMERATE:["segment_revenue","segment_ebitda","segment_net_debt","minority_interest_pct","holding_discount_pct","sotp_evidence"],
 DISTRIBUTION_INDUSTRIAL:["distribution_volume","distribution_margin_pct","industrial_land_bank_ha","industrial_sales","recurring_rental_income","joint_venture_share"],
 PROPERTY:["rnav_per_share","marketing_sales","marketing_sales_conversion_pct","land_bank_ha","land_cost_per_sqm","recurring_income_pct","development_margin_pct","net_debt"],
 PHARMA_HEALTHCARE:["branded_generic_mix","otc_ethical_mix","pipeline_evidence","bpom_registration_status","api_import_pct","usd_exposure","rnd_intensity_pct","distribution_reach"]
} as const;
export type SectorModule=keyof typeof SECTOR_REQUIRED_METRICS;
export type SectorMetric={value:number|string|null;unit:string|null;source:string|null;asOf:string|null;audited:boolean|null};
export function assessSectorMetrics(sector:SectorModule,metrics:Record<string,SectorMetric>|null):{status:"COMPLETE"|"PARTIAL"|"UNUSABLE";missing:string[];invalid:string[];completeCount:number;requiredCount:number}{
 const required=SECTOR_REQUIRED_METRICS[sector];
 if(!metrics)return {status:"UNUSABLE",missing:[...required],invalid:[],completeCount:0,requiredCount:required.length};
 const missing=required.filter(k=>!(k in metrics)||metrics[k]?.value===null||metrics[k]?.value===undefined);
 const invalid=required.filter(k=>{const m=metrics[k];if(!m||m.value===null||m.value===undefined)return false;return !m.unit?.trim()||!m.source?.trim()||!m.asOf||!Number.isFinite(Date.parse(m.asOf))||m.audited===null|| (typeof m.value==="number"&&!Number.isFinite(m.value));});
 const completeCount=required.length-missing.length-invalid.length;
 return {status:missing.length||invalid.length?"PARTIAL":"COMPLETE",missing,invalid,completeCount,requiredCount:required.length};
}
