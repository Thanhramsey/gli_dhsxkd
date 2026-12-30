import type { AdMetrics, AdService, AdSummary } from '../types/attack-defense'

export type AdObjective = 'retain' | 'grow'
export type AdAssessment = 'unavailable' | 'both-worse' | 'retention-worse' | 'growth-worse' | 'stable'
export interface AdTarget { actual: number; limit: number; gap: number; rate: number; reference: number; existing: number }
export interface AdPriority extends AdTarget { item: AdSummary; share: number }
export interface AdServiceContext { key: AdService; name: string; current: AdMetrics; previous: AdMetrics }
export interface AdAdvice { key: string; title: string; icon: string; tone: 'error'|'primary'|'success'|'info'; evidence: string; actions: string[]; tracking: string }
const nonnegative = (value: number | null): value is number => value != null && Number.isFinite(value) && value >= 0

/** Fixed reference on the current cohort, not a forecast or a change to completed results. */
export function adTarget(metrics: AdMetrics, reference: AdMetrics, objective: AdObjective): AdTarget | null {
  const existing = metrics.existing
  const rate = objective === 'retain' ? metrics.churn : metrics.attack
  const benchmark = objective === 'retain' ? reference.churn : reference.attack
  const actual = objective === 'retain' ? metrics.existingTerminated : metrics.developed
  if (!nonnegative(existing) || existing === 0 || !nonnegative(actual) || !nonnegative(rate) || !nonnegative(benchmark)) return null
  if (objective === 'retain' && (actual > existing || benchmark > 100)) return null
  const raw = existing * benchmark / 100
  // Remove only floating-point noise around an exact integer, before discrete rounding.
  const snapped = Math.abs(raw - Math.round(raw)) < 1e-9 ? Math.round(raw) : raw
  const limit = objective === 'retain' ? Math.floor(snapped) : Math.ceil(snapped)
  const gap = Math.max(0, objective === 'retain' ? actual - limit : limit - actual)
  return { actual, limit, gap, rate, reference: benchmark, existing }
}

export function adAnalyze(items: AdSummary[], current: AdMetrics, previous: AdMetrics, baseline: AdMetrics) {
  const comparable = [current.attack, previous.attack, current.churn, previous.churn].every(nonnegative)
  const growthWorse = comparable && current.attack! < previous.attack!
  const retentionWorse = comparable && current.churn! > previous.churn!
  const assessment: AdAssessment = !comparable ? 'unavailable' : growthWorse && retentionWorse ? 'both-worse' : retentionWorse ? 'retention-worse' : growthWorse ? 'growth-worse' : 'stable'
  function priorities(objective: AdObjective) {
    const evaluated = items.map(item => ({ item, target: adTarget(item.current, baseline, objective) }))
    const entries = evaluated.flatMap(({ item, target }) => target && target.gap > 0 ? [{ ...target, item, share: 0 }] : [])
      .sort((a, b) => b.gap - a.gap || b.actual - a.actual || a.item.key.localeCompare(b.item.key))
    const total = entries.reduce((sum, entry) => sum + entry.gap, 0)
    for (const entry of entries) entry.share = entry.gap / total * 100
    return { entries, total, assessed: evaluated.filter(entry => entry.target != null).length,
      excluded: evaluated.filter(entry => entry.target == null).length,
      topShare: total ? entries.slice(0, 3).reduce((sum, entry) => sum + entry.gap, 0) / total * 100 : 0 }
  }
  function drivers(field: 'existingTerminated' | 'developed', direction: 1 | -1) {
    let assessed = 0
    const entries = items.flatMap(item => {
      const now = item.current[field], before = item.previous[field]
      if (!nonnegative(now) || !nonnegative(before)) return []
      if (field === 'existingTerminated' && [item.current, item.previous].some(metrics => !nonnegative(metrics.existing) || metrics.existingTerminated! > metrics.existing!)) return []
      assessed++
      const change = (now - before) * direction
      return change > 0 ? [{ item, change, share: 0 }] : []
    }).sort((a, b) => b.change - a.change || a.item.key.localeCompare(b.item.key))
    const total = entries.reduce((sum, entry) => sum + entry.change, 0)
    for (const entry of entries) entry.share = entry.change / total * 100
    return { entries, total, assessed, excluded: items.length - assessed }
  }
  return { assessment, retain: priorities('retain'), grow: priorities('grow'),
    churnIncrease: drivers('existingTerminated', 1), developmentDrop: drivers('developed', -1),
    previousTargets: { retain: adTarget(current, previous, 'retain'), grow: adTarget(current, previous, 'grow') } }
}

/** Operational prompts are conditional on measured indicators, not inferred causes. */
export function adActionPlan(items: AdSummary[], current: AdMetrics, previous: AdMetrics, baseline: AdMetrics, service: AdService = 'all', services: AdServiceContext[] = []): AdAdvice[] {
  const result=adAnalyze(items,current,previous,baseline), advice:AdAdvice[]=[]
  const count=(n:number)=>new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2}).format(n)
  const names=(objective:AdObjective)=>result[objective].entries.slice(0,2).map(e=>e.item.name).join(', ')
  const retention=result.previousTargets.retain,growth=result.previousTargets.grow
  const retentionServices=service==='all'?adServiceFocus(services,'retain'):[],growthServices=service==='all'?adServiceFocus(services,'grow'):[]
  if ((retention?.gap??0)>0 || result.retain.entries.length || retentionServices.length) {
    const focus=names('retain')
    advice.push({key:'retain',title:'Chặn rời mạng từ tập thuê bao hiện hữu',icon:'mdi-shield-account-outline',tone:'error',
      evidence:retention?.gap ? `Tỷ lệ thanh lý hiện hữu ${count(current.churn!)}%, kỳ trước ${count(previous.churn!)}%. Số thanh lý cao hơn mốc tham chiếu ${count(retention.gap)} thuê bao trên quy mô kỳ này.` : result.retain.entries.length ? `${count(result.retain.entries.length)} khu vực có tỷ lệ thanh lý hiện hữu cao hơn bình quân tỉnh trong phạm vi dịch vụ đang xem.` : `${count(retentionServices.length)} dịch vụ có tỷ lệ thanh lý hiện hữu tăng so với kỳ trước, dù chỉ tiêu tổng có thể không xấu hơn. Cần xem riêng cơ cấu dịch vụ.`,
      actions:[
        focus ? `Ưu tiên ${focus}; rà các trường hợp thanh lý để xác định nhóm nguyên nhân cần xử lý.` : 'Rà các khu vực tăng thanh lý hiện hữu nhiều nhất; tách lý do chất lượng, cước và nhu cầu để kiểm chứng.',
        'KT đối chiếu sự cố, chất lượng và lần xử lý lặp lại; KD/AM rà lịch sử chăm sóc, gói cước và nhu cầu của tập thuê bao còn hoạt động có dấu hiệu rủi ro.',
        'Giao đầu mối xử lý từng trường hợp còn có thể giữ chân; theo dõi kết quả liên hệ và xử lý đến khi hoàn tất, không chỉ đếm số cuộc gọi.',
      ],tracking:'Theo dõi hằng tuần: số trường hợp rủi ro đã xử lý, thanh lý hiện hữu mới phát sinh và tỷ lệ giữ chân. Thanh lý đã xảy ra dùng để rút kinh nghiệm, không tính là có thể thu hồi.'})
  }
  if ((growth?.gap??0)>0 || result.grow.entries.length || growthServices.length) {
    const focus=names('grow')
    const operational=service==='mytv' ? 'Kiểm tra điều kiện sử dụng, thiết bị và tiến độ kích hoạt MyTV; rà nhu cầu bán kèm trên tập khách hàng phù hợp, tránh ghi nhận khi chưa hoàn tất.' : service==='mesh' ? 'Khảo sát vùng phủ Wi-Fi và nhu cầu thực tế của khách hàng Fiber; tư vấn Mesh đúng điểm thiếu phủ sóng, kiểm tra cấu hình sau lắp.' : service==='camera' ? 'Rà nhu cầu giám sát tại hộ kinh doanh/doanh nghiệp; kiểm tra vị trí lắp, kết nối và tiến độ bàn giao Camera.' : 'Rà hồ sơ bán hàng còn chờ khảo sát, hạ tầng, lắp đặt hoặc kích hoạt; phối hợp KT/KD/AM tháo gỡ đúng điểm nghẽn được xác nhận.'
    advice.push({key:'grow',title:'Khôi phục nguồn phát triển mới',icon:'mdi-account-plus-outline',tone:'primary',
      evidence:growth?.gap ? `Tỷ lệ PTM ${count(current.attack!)}%, kỳ trước ${count(previous.attack!)}%. Cần thêm ${count(growth.gap)} thuê bao để đạt mốc ${count(growth.limit)} trên quy mô hiện hữu kỳ này.` : result.grow.entries.length ? `${count(result.grow.entries.length)} khu vực có tỷ lệ PTM thấp hơn bình quân tỉnh trong phạm vi dịch vụ đang xem.` : `${count(growthServices.length)} dịch vụ có tỷ lệ PTM giảm so với kỳ trước, dù chỉ tiêu tổng có thể không xấu hơn. Ưu tiên xem riêng các dịch vụ này.`,
      actions:[focus ? `Bắt đầu từ ${focus}; rà danh sách cơ hội thực tế, phân người phụ trách và hạn hoàn tất từng hồ sơ.` : 'Đối chiếu khu vực giảm PTM nhiều nhất, rà nguồn cơ hội và khả năng hoàn tất trước khi giao mục tiêu bổ sung.',operational,'Theo dõi số cơ hội đã tiếp cận → đủ điều kiện → hoàn tất; ưu tiên hồ sơ có khả năng chuyển đổi, đồng thời kiểm tra chất lượng sau phát triển.'],
      tracking:'Theo dõi hằng tuần: PTM hoàn tất, hồ sơ chờ theo từng điểm nghẽn và tỷ lệ chuyển đổi. Mốc bổ sung là kịch bản so sánh, cần đối chiếu năng lực thực tế trước khi giao việc.'})
  }
  if (nonnegative(current.terminated) && nonnegative(current.developed) && current.terminated>current.developed) {
    advice.push({key:'balance',title:'PTM chưa bù được thanh lý tổng',icon:'mdi-scale-balance',tone:'error',
      evidence:`PTM ${count(current.developed)} thuê bao, thanh lý tổng ${count(current.terminated)} thuê bao; chênh lệch phát sinh là -${count(current.terminated-current.developed)} thuê bao.`,
      actions:['Tách thanh lý thuộc tập đầu kỳ và các trường hợp còn lại, kiểm tra phân loại và nguyên nhân thực tế; tránh chỉ tăng PTM để che mức rời mạng.','Kết hợp kế hoạch giữ chân và nguồn PTM có thể hoàn tất; kiểm tra chất lượng lắp đặt/kích hoạt và chăm sóc sau bàn giao.'],
      tracking:'Theo dõi PTM và thanh lý tổng song song. Chênh lệch này chưa phải biến động thuê bao hiện hữu cuối kỳ vì có thể có điều chỉnh khác trong nguồn.'})
  }
  if (!retention || !growth) advice.push({key:'verify',title:'Bổ sung dữ liệu trước khi giao mục tiêu',icon:'mdi-database-check-outline',tone:'info',evidence:'Chưa đủ mẫu số hiện hữu hoặc số liệu kỳ trước hợp lệ cho một hay nhiều chỉ tiêu.',actions:['Đối chiếu hiện hữu đầu kỳ, PTM và thanh lý hiện hữu của cả hai kỳ; xác nhận cùng phạm vi dịch vụ và khoảng ngày so sánh.'],tracking:'Chưa lượng hóa phần thiếu khi mẫu số hoặc dữ liệu so sánh chưa hợp lệ.'})
  if (retention && growth && !advice.length) advice.push({key:'maintain',title:'Giữ nhịp tốt và kiểm tra chất lượng phát triển',icon:'mdi-check-decagram-outline',tone:'success',evidence:'Hai chỉ tiêu không yếu hơn kỳ trước và chưa có khu vực yếu hơn bình quân tỉnh trong phạm vi đang xem.',actions:['Duy trì các kênh và cách làm đang hiệu quả; đối chiếu nhóm khu vực tăng tốt để chia sẻ cách triển khai.','Kiểm tra chất lượng bàn giao và chăm sóc sau phát triển; tiếp tục theo dõi rời mạng để tránh tăng sản lượng nhưng giảm chất lượng giữ chân.'],tracking:'Theo dõi đồng thời tỷ lệ PTM và giữ chân; không kết luận tốt chỉ từ số lượng phát triển mới.'})
  return advice
}

export function adServiceFocus(items: AdServiceContext[], objective: AdObjective) {
  return items.flatMap(item=>{
    const target=adTarget(item.current,item.previous,objective)
    return target&&target.gap>0?[{...item,target}]:[]
  }).sort((a,b)=>b.target.gap-a.target.gap||a.key.localeCompare(b.key))
}
