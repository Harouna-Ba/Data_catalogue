import { useMemo } from 'react';

export interface DataQualityMetric {
  name: string;
  value: number;
  severity: 'info' | 'warning' | 'critical';
  description: string;
  impact: 'low' | 'medium' | 'high';
}

export interface ValidationRule {
  id: string;
  label: string;
  description: string;
  severity: 'warning' | 'fail';
  passed: boolean;
  failureRate: number; // 0-100
  affectedRows: number;
  suggestion: string;
}

export interface DataQualityScore {
  overallScore: number; // 0-100
  reliability: 'Critical' | 'Poor' | 'Fair' | 'Good' | 'Excellent';
  metrics: DataQualityMetric[];
  rules: ValidationRule[];
  anomalies: {
    total: number;
    byType: Record<string, number>;
  };
  lastEvaluated: Date;
}

/**
 * Real production-grade data quality evaluation
 * Analyzes actual data patterns, anomalies, and consistency issues
 */
export function useDataQuality(dataset: any, insights: any) {
  return useMemo(() => {
    if (!dataset || !insights) return null;

    const rows = dataset.rows;
    const headers = dataset.headers;
    const totalRows = rows.length;

    if (totalRows === 0) {
      return {
        overallScore: 0,
        reliability: 'Critical',
        metrics: [],
        rules: [],
        anomalies: { total: 0, byType: {} },
        lastEvaluated: new Date(),
      } as DataQualityScore;
    }

    // === REAL QUALITY METRICS ===
    const metrics: DataQualityMetric[] = [];
    const rules: ValidationRule[] = [];
    let anomalyCount = 0;
    const anomaliesByType: Record<string, number> = {};

    // 1. Data Completeness Analysis
    const nullCols = insights.cols.filter((c: any) => c.nullPct > 0);
    const avgNullPct = nullCols.length > 0
      ? nullCols.reduce((a: number, c: any) => a + c.nullPct, 0) / nullCols.length
      : 0;
    
    const completenessScore = 100 - avgNullPct;
    metrics.push({
      name: 'Data Completeness',
      value: completenessScore,
      severity: completenessScore >= 95 ? 'info' : completenessScore >= 80 ? 'warning' : 'critical',
      description: `${(100 - completenessScore).toFixed(1)}% of cells are null/missing`,
      impact: completenessScore >= 95 ? 'low' : completenessScore >= 80 ? 'medium' : 'high',
    });

    // 2. Duplicate Detection
    const uniqueRowCount = new Set(rows.map(r => JSON.stringify(r))).size;
    const duplicateRate = ((totalRows - uniqueRowCount) / totalRows) * 100;
    
    metrics.push({
      name: 'Duplication Rate',
      value: 100 - duplicateRate,
      severity: duplicateRate <= 1 ? 'info' : duplicateRate <= 5 ? 'warning' : 'critical',
      description: `${duplicateRate.toFixed(2)}% duplicate rows detected`,
      impact: duplicateRate <= 1 ? 'low' : duplicateRate <= 5 ? 'medium' : 'high',
    });

    if (duplicateRate > 1) {
      anomalyCount += Math.floor((totalRows * duplicateRate) / 100);
      anomaliesByType['duplicates'] = Math.floor((totalRows * duplicateRate) / 100);
    }

    // 3. Outlier Detection
    let outlierCount = 0;
    insights.cols.forEach((col: any) => {
      if (col.type && (col.type === 'BIGINT' || col.type === 'DOUBLE')) {
        const numValues = rows
          .map((r: any) => Number(r[headers.indexOf(col.name)]))
          .filter((v: number) => !isNaN(v));
        
        if (numValues.length > 0) {
          const mean = numValues.reduce((a: number, b: number) => a + b, 0) / numValues.length;
          const variance = numValues.reduce((a: number, b: number) => a + Math.pow(b - mean, 2), 0) / numValues.length;
          const stdDev = Math.sqrt(variance);
          
          const outliers = numValues.filter((v: number) => Math.abs(v - mean) > 3 * stdDev).length;
          outlierCount += outliers;
        }
      }
    });

    const outlierRate = (outlierCount / totalRows) * 100;
    metrics.push({
      name: 'Anomalies (Outliers)',
      value: Math.max(0, 100 - outlierRate),
      severity: outlierRate <= 2 ? 'info' : outlierRate <= 5 ? 'warning' : 'critical',
      description: `${outlierRate.toFixed(2)}% potential outliers detected`,
      impact: outlierRate <= 2 ? 'low' : outlierRate <= 5 ? 'medium' : 'high',
    });

    if (outlierRate > 2) {
      anomaliesByType['outliers'] = outlierCount;
      anomalyCount += outlierCount;
    }

    // 4. Data Type Consistency
    const typeConsistencyIssues = insights.cols.filter((col: any) => {
      const columnIndex = headers.indexOf(col.name);
      const values = rows.map((r: any) => r[columnIndex]);
      const nonNullValues = values.filter((v: any) => v !== null && v !== undefined && v !== '');
      
      if (nonNullValues.length === 0) return false;

      // Check for type inconsistency
      if (col.type === 'BIGINT' || col.type === 'DOUBLE') {
        const validNumbers = nonNullValues.filter((v: any) => !isNaN(Number(v)));
        return validNumbers.length < nonNullValues.length * 0.95;
      }
      return false;
    }).length;

    metrics.push({
      name: 'Type Consistency',
      value: Math.max(0, 100 - (typeConsistencyIssues / headers.length) * 100),
      severity: typeConsistencyIssues === 0 ? 'info' : typeConsistencyIssues <= 2 ? 'warning' : 'critical',
      description: `${typeConsistencyIssues} column(s) with type inconsistencies`,
      impact: typeConsistencyIssues === 0 ? 'low' : typeConsistencyIssues <= 2 ? 'medium' : 'high',
    });

    if (typeConsistencyIssues > 0) {
      anomaliesByType['type_mismatches'] = typeConsistencyIssues;
      anomalyCount += typeConsistencyIssues * 10; // Weight this issue
    }

    // === VALIDATION RULES ===

    // Rule 1: Completeness threshold
    const criticalCols = insights.cols.filter((c: any) => c.nullPct > 30);
    const completenessRule: ValidationRule = {
      id: 'completeness',
      label: 'Critical Null Values',
      description: `${criticalCols.length} column(s) with >30% null values`,
      severity: criticalCols.length > 0 ? 'fail' : 'warning',
      passed: criticalCols.length === 0,
      failureRate: criticalCols.length > 0 ? Math.min(100, (criticalCols.length / headers.length) * 100) : 0,
      affectedRows: Math.floor(totalRows * (criticalCols.length / headers.length)),
      suggestion: criticalCols.length > 0 
        ? `Consider imputing or removing ${criticalCols.map(c => c.name).join(', ')}`
        : 'Data completeness is acceptable',
    };
    rules.push(completenessRule);

    // Rule 2: Duplicate rows
    const duplicateRule: ValidationRule = {
      id: 'duplicates',
      label: 'Duplicate Records',
      description: `${Math.floor(totalRows - uniqueRowCount)} duplicate row(s)`,
      severity: duplicateRate > 5 ? 'fail' : 'warning',
      passed: duplicateRate <= 1,
      failureRate: duplicateRate,
      affectedRows: totalRows - uniqueRowCount,
      suggestion: duplicateRate > 1 
        ? `Remove ${totalRows - uniqueRowCount} duplicate records`
        : 'No significant duplicates detected',
    };
    rules.push(duplicateRule);

    // Rule 3: Outlier detection
    const outlierRule: ValidationRule = {
      id: 'outliers',
      label: 'Statistical Outliers',
      description: `${outlierCount} potential outlier(s) detected`,
      severity: outlierRate > 5 ? 'fail' : outlierRate > 2 ? 'warning' : 'warning',
      passed: outlierRate <= 2,
      failureRate: outlierRate,
      affectedRows: outlierCount,
      suggestion: outlierRate > 2
        ? 'Investigate outlier values; may require domain expert review'
        : 'Outlier level within acceptable range',
    };
    rules.push(outlierRule);

    // Rule 4: Type consistency
    const typeRule: ValidationRule = {
      id: 'types',
      label: 'Data Type Consistency',
      description: `${typeConsistencyIssues} column(s) with type mismatches`,
      severity: typeConsistencyIssues > 2 ? 'fail' : typeConsistencyIssues > 0 ? 'warning' : 'warning',
      passed: typeConsistencyIssues === 0,
      failureRate: (typeConsistencyIssues / headers.length) * 100,
      affectedRows: Math.floor(totalRows * (typeConsistencyIssues / headers.length)),
      suggestion: typeConsistencyIssues > 0
        ? 'Standardize data types in problematic columns'
        : 'All columns match their declared types',
    };
    rules.push(typeRule);

    // === CALCULATE OVERALL SCORE ===
    const metricScore = metrics.reduce((sum, m) => sum + m.value, 0) / metrics.length;
    const rulesPenalty = rules.filter(r => !r.passed).length * 15; // Each failed rule -15 points
    const overallScore = Math.max(0, Math.min(100, metricScore - rulesPenalty));

    // Determine reliability status
    let reliability: 'Critical' | 'Poor' | 'Fair' | 'Good' | 'Excellent';
    if (overallScore >= 90) reliability = 'Excellent';
    else if (overallScore >= 75) reliability = 'Good';
    else if (overallScore >= 60) reliability = 'Fair';
    else if (overallScore >= 40) reliability = 'Poor';
    else reliability = 'Critical';

    return {
      overallScore: Math.round(overallScore),
      reliability,
      metrics,
      rules,
      anomalies: {
        total: anomalyCount,
        byType: anomaliesByType,
      },
      lastEvaluated: new Date(),
    } as DataQualityScore;
  }, [dataset, insights]);
}
