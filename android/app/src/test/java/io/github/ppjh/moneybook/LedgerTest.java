package io.github.ppjh.moneybook;

import static org.junit.Assert.*;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public class LedgerTest {
  private Ledger.Entry entry(String id, String type, long amount, String date, String note) {
    return new Ledger.Entry(id, type, amount, "餐饮", note, date, 1792281600000L);
  }

  @Test
  public void decimalMoneyIsExact() {
    assertEquals(Long.valueOf(30), Ledger.amount("0.1+0.2"));
    assertEquals(Long.valueOf(1), Ledger.amount("0.005"));
    assertEquals("-12.50", Ledger.money(-1250));
  }

  @Test
  public void arithmeticSupportsPrecedenceAndUnicode() {
    assertEquals(Long.valueOf(3090), Ledger.amount("(12.5+2.95)×2"));
    assertEquals(Long.valueOf(500), Ledger.amount("20÷4"));
    assertEquals(Long.valueOf(700), Ledger.amount("1+2*3"));
  }

  @Test
  public void invalidAmountsAreRejected() {
    for (String input :
        Arrays.asList(
            "",
            "0",
            "-1",
            "1/0",
            "1e3",
            "NaN",
            "1;alert(1)",
            "(1+2",
            "1..2",
            "999999999.999",
            "1+")) assertNull(input, Ledger.amount(input));
  }

  @Test
  public void maximumAmountIsCompatibleWithWeb() {
    assertEquals(Long.valueOf(Ledger.MAX_CENTS), Ledger.amount("999999999.99"));
    assertNull(Ledger.amount("1000000000"));
  }

  @Test
  public void realCalendarDatesOnly() {
    assertTrue(Ledger.validDate("2024-02-29"));
    for (String date :
        Arrays.asList("2025-02-29", "2026-13-01", "2026-2-03", "0000-01-01", "2026-04-31"))
      assertFalse(date, Ledger.validDate(date));
  }

  @Test
  public void filterMonthTypeCategoryAndKeyword() {
    List<Ledger.Entry> rows =
        Arrays.asList(
            entry("a", "expense", 1250, "2026-10-18", "午饭"),
            entry("b", "income", 5000, "2026-09-18", "工资"));
    assertEquals(1, Ledger.filter(rows, "2026-10", false, "all", "全部分类", "").size());
    assertEquals(1, Ledger.filter(rows, "2026-10", true, "income", "全部分类", "工资").size());
    assertEquals(0, Ledger.filter(rows, "2026-10", false, "income", "全部分类", "").size());
    assertEquals(1, Ledger.filter(rows, "2026-10", false, "expense", "餐饮", "12.50").size());
  }

  @Test
  public void repairExpenseKeepsItsCategoryInFiltersTotalsAndBackup() throws Exception {
    assertTrue(Arrays.asList(Ledger.EXPENSE).contains("维修"));
    assertFalse(Arrays.asList(Ledger.INCOME).contains("维修"));
    assertEquals(Ledger.EXPENSE.length, Ledger.EXPENSE_EMOJI.length);
    assertEquals("🔧", Ledger.emoji("expense", "维修"));
    Ledger.Entry repair =
        new Ledger.Entry("repair", "expense", 18850, "维修", "修水管", "2026-10-23", 1);
    List<Ledger.Entry> rows =
        Arrays.asList(repair, entry("existing", "expense", 1250, "2026-10-23", "午饭"));
    assertEquals(1, Ledger.filter(rows, "2026-10", false, "expense", "维修", "").size());
    assertEquals(Long.valueOf(18850), Ledger.byCategory(rows).get("维修"));
    Ledger.ImportData parsed =
        Ledger.parse(
            Ledger.backup(rows, Collections.emptyMap(), "light", new JSONObject()).toString());
    assertEquals(2, parsed.entries.size());
    assertEquals(
        18850, Ledger.filter(parsed.entries, "2026-10", false, "all", "维修", "").get(0).amount);
    assertEquals(
        "existing", Ledger.filter(parsed.entries, "2026-10", false, "all", "餐饮", "").get(0).id);
  }

  @Test
  public void amountComparisonsMatchExactCentBoundariesAndKeywords() {
    List<Ledger.Entry> rows = amountSearchRows();
    String[][] cases = {
      {">100", "d,e,f"},
      {">=100", "c,d,e,f"},
      {"<100", "a,b"},
      {"<=100", "a,b,c"},
      {"=100", "c"},
      {"≥100.01", "d,e,f"},
      {"≤0.01", "a"},
      {"大于100", "d,e,f"},
      {"小于100", "a,b"},
      {"大于等于100", "c,d,e,f"},
      {"小于等于100", "a,b,c"},
      {"至少100", "c,d,e,f"},
      {"至多100", "a,b,c"},
      {"不低于100", "c,d,e,f"},
      {"不高于100", "a,b,c"},
      {"> ¥100 元", "d,e,f"},
      {">￥1,000.00", ""},
      {">999.99", "f"},
      {">.01", "b,c,d,e,f"},
      {">100.01", "e,f"},
      {"<0.01", ""},
      {">0", "a,b,c,d,e,f"},
      {">=100 <200", "c,d"},
      {"维修 >100", "d,f"},
      {"维修 >=100 <200", "c,d"},
      {">100 维修", "d,f"},
      {"100.00", "c"},
      {"COFFEE", "b"},
      {"水管 >100", "d"},
      {"收入 >100", "e"},
      {"支出 >100", "d,f"}
    };
    for (String[] item : cases) {
      String ids =
          String.join(
              ",",
              Ledger.filter(rows, "2026-10", true, "all", "全部分类", item[0]).stream()
                  .map(r -> r.id)
                  .sorted()
                  .toArray(String[]::new));
      assertEquals(item[0], item[1], ids);
    }
  }

  @Test
  public void amountSearchCombinesWithMonthTypeCategoryAndMaximum() {
    List<Ledger.Entry> rows = amountSearchRows();
    assertEquals(2, Ledger.filter(rows, "2026-10", false, "all", "全部分类", ">100").size());
    assertEquals(1, Ledger.filter(rows, "2026-10", false, "expense", "全部分类", ">100").size());
    assertEquals(1, Ledger.filter(rows, "2026-10", false, "all", "维修", ">100").size());
    assertEquals("d", Ledger.filter(rows, "2026-10", false, "all", "维修", ">100").get(0).id);
    List<Ledger.Entry> maximum =
        Collections.singletonList(
            new Ledger.Entry("max", "expense", Ledger.MAX_CENTS, "维修", "", "2026-10-28", 1));
    assertEquals(
        1, Ledger.filter(maximum, "2026-10", false, "all", "全部分类", "=999999999.99").size());
    assertEquals(
        0, Ledger.filter(maximum, "2026-10", false, "all", "全部分类", ">999999999.99").size());
  }

  @Test
  public void malformedAmountConditionsNeverExpandResults() {
    for (String text :
        Arrays.asList(
            ">",
            ">=",
            ">-1",
            ">1.001",
            ">1,00",
            ">Infinity",
            ">NaN",
            ">1e2",
            ">100abc",
            ">1000000000",
            ">>100",
            ">=100 <",
            "=100 <200foo",
            ">１００")) {
      assertTrue(
          text, Ledger.filter(amountSearchRows(), "2026-10", true, "all", "全部分类", text).isEmpty());
    }
  }

  private List<Ledger.Entry> amountSearchRows() {
    return Arrays.asList(
        new Ledger.Entry("a", "expense", 1, "维修", "", "2026-10-01", 1),
        new Ledger.Entry("b", "expense", 9999, "餐饮", "Coffee", "2026-10-02", 2),
        new Ledger.Entry("c", "expense", 10000, "维修", "保养", "2026-10-03", 3),
        new Ledger.Entry("d", "expense", 10001, "维修", "水管", "2026-10-04", 4),
        new Ledger.Entry("e", "income", 20000, "工资", "", "2026-10-05", 5),
        new Ledger.Entry("f", "expense", 100000, "维修", "", "2026-09-01", 6));
  }

  @Test
  public void totalsDoNotConfuseIncomeAndExpense() {
    List<Ledger.Entry> rows =
        Arrays.asList(
            entry("a", "expense", 1250, "2026-10-18", ""),
            entry("b", "income", 9000, "2026-10-18", ""));
    assertEquals(1250, Ledger.total(rows, false));
    assertEquals(9000, Ledger.total(rows, true));
    assertEquals(Long.valueOf(1250), Ledger.byCategory(rows).get("餐饮"));
  }

  @Test
  public void nativeExportRoundTripsWebFields() throws Exception {
    Map<String, Long> budgets = new HashMap<>();
    budgets.put("2026-10", 200000L);
    JSONObject json =
        Ledger.backup(
            Collections.singletonList(entry("a", "expense", 1250, "2026-10-18", "演示记录")),
            budgets,
            "dark",
            new JSONObject());
    Ledger.ImportData parsed = Ledger.parse(json.toString());
    assertEquals(1, parsed.entries.size());
    assertEquals("a", parsed.entries.get(0).id);
    assertEquals(1250, parsed.entries.get(0).amount);
    assertEquals(Long.valueOf(200000), parsed.budgets.get("2026-10"));
    assertFalse(json.toString().contains("pin"));
    assertFalse(json.toString().contains("backupUri"));
  }

  @Test
  public void supportsLegacyArraysAndBom() throws Exception {
    String legacy =
        "\uFEFF[{\"date\":\"2026-10-18\",\"amount\":\"1250\",\"type\":\"expense\",\"cat\":\"餐饮\",\"note\":\"演示记录\",\"ts\":1792281600000}]";
    Ledger.ImportData data = Ledger.parse(legacy);
    assertEquals("legacy-1o82z7ce6bglu", data.entries.get(0).id);
  }

  @Test
  public void legacyIdStableWithSlashAndQuotes() throws Exception {
    String id = Ledger.legacyId("2026-10-18", 100, "expense", "其他", "</script>\n\"🍚", 0);
    assertEquals("legacy-fq7kfa11wmchk", id);
  }

  @Test
  public void invalidRowDoesNotConsumeAValidId() throws Exception {
    JSONObject bad = new JSONObject().put("id", "same").put("amount", 1).put("date", "2026-02-30");
    JSONObject good = entry("same", "expense", 100, "2026-10-18", "").json();
    Ledger.ImportData parsed = Ledger.parse(new JSONArray().put(bad).put(good).toString());
    assertEquals(1, parsed.skipped);
    assertEquals("same", parsed.entries.get(0).id);
  }

  @Test
  public void importSkipsBadRowsWithoutLosingGoodRows() throws Exception {
    JSONArray rows = new JSONArray();
    rows.put(entry("a", "expense", 100, "2026-10-18", "").json());
    rows.put(new JSONObject().put("date", "2026-02-30").put("amount", 100));
    rows.put(new JSONObject().put("date", "2026-10-18").put("amount", true));
    rows.put(new JSONObject().put("date", "2026-10-18").put("amount", -20));
    rows.put(new JSONObject().put("date", "2026-10-18").put("amount", 1.5));
    Ledger.ImportData parsed = Ledger.parse(new JSONObject().put("records", rows).toString());
    assertEquals(1, parsed.entries.size());
    assertEquals(4, parsed.skipped);
  }

  @Test
  public void duplicateIdsReceiveStableSuffixes() throws Exception {
    JSONObject row = entry("same", "expense", 100, "2026-10-18", "").json();
    Ledger.ImportData data = Ledger.parse(new JSONArray().put(row).put(row).put(row).toString());
    assertEquals("same", data.entries.get(0).id);
    assertEquals("same-duplicate-1", data.entries.get(1).id);
    assertEquals("same-duplicate-2", data.entries.get(2).id);
  }

  @Test
  public void invalidBudgetsCannotReachDatabase() throws Exception {
    JSONObject budgets =
        new JSONObject()
            .put("2026-10", 2000)
            .put("2026-13", 3)
            .put("2026-11", -1)
            .put("2026-12", "500");
    JSONObject root =
        new JSONObject()
            .put(
                "records", new JSONArray().put(entry("a", "expense", 100, "2026-10-18", "").json()))
            .put("config", new JSONObject().put("budgets", budgets).put("pin", "malicious"));
    Ledger.ImportData data = Ledger.parse(root.toString());
    assertEquals(1, data.budgets.size());
    assertEquals(Long.valueOf(2000), data.budgets.get("2026-10"));
  }

  @Test
  public void emptyImportIsRejected() {
    for (String input : Arrays.asList("{}", "[]", "{\"records\":[]}", "not JSON")) {
      try {
        Ledger.parse(input);
        fail(input);
      } catch (Exception expected) {
      }
    }
  }

  @Test
  public void csvEscapesSpreadsheetFormulasAndQuotes() {
    String csv =
        Ledger.csv(
            Collections.singletonList(entry("a", "expense", 1250, "2026-10-18", "=SUM(1,2)\n\"")));
    assertTrue(csv.startsWith("\uFEFF"));
    assertTrue(csv.contains("12.50"));
    assertTrue(csv.contains("'="));
    assertTrue(csv.contains("\"\""));
  }

  @Test
  public void unicodeTruncationDoesNotSplitEmoji() {
    assertEquals("ab", Ledger.truncate("ab🍚", 3));
    assertEquals("ab🍚", Ledger.truncate("ab🍚", 4));
  }

  @Test
  public void categoriesMatchWeb() {
    assertEquals(22, Ledger.EXPENSE.length);
    assertEquals(7, Ledger.INCOME.length);
    assertEquals(Ledger.EXPENSE.length, Ledger.EXPENSE_EMOJI.length);
    assertEquals("生鲜", Ledger.EXPENSE[1]);
    assertEquals("🥬", Ledger.emoji("expense", "生鲜"));
    assertFalse(Arrays.asList(Ledger.INCOME).contains("生鲜"));
    assertEquals("会员", Ledger.EXPENSE[Arrays.asList(Ledger.EXPENSE).indexOf("娱乐") + 1]);
    assertEquals("手办", Ledger.EXPENSE[Arrays.asList(Ledger.EXPENSE).indexOf("会员") + 1]);
    assertEquals("💳", Ledger.emoji("expense", "会员"));
    assertEquals("学习", Ledger.EXPENSE[Arrays.asList(Ledger.EXPENSE).indexOf("手办") + 1]);
    assertEquals("🧸", Ledger.emoji("expense", "手办"));
    assertEquals("🧸", Ledger.emoji("expense", "玩具"));
    assertFalse(Arrays.asList(Ledger.EXPENSE).contains("玩具"));
    assertFalse(Arrays.asList(Ledger.INCOME).contains("手办"));
    assertFalse(Arrays.asList(Ledger.INCOME).contains("玩具"));
    assertTrue(Arrays.asList(Ledger.EXPENSE).contains("理财"));
    assertFalse(Arrays.asList(Ledger.EXPENSE).contains("水电"));
    assertFalse(Arrays.asList(Ledger.EXPENSE).contains("宠物"));
    assertTrue(Arrays.asList(Ledger.INCOME).contains("理财"));
    assertEquals("📈", Ledger.emoji("expense", "理财"));
    assertEquals("📈", Ledger.emoji("income", "理财"));
    assertEquals("理财", Ledger.EXPENSE[Arrays.asList(Ledger.EXPENSE).indexOf("token") - 1]);
    assertEquals("🪙", Ledger.emoji("expense", "token"));
  }

  @Test
  public void collectibleExpenseKeepsCategoryAmountAndExistingRowsThroughBackup() throws Exception {
    List<Ledger.Entry> rows =
        Arrays.asList(
            new Ledger.Entry("toy", "expense", 12990, "手办", "积木", "2026-12-04", 1),
            new Ledger.Entry("existing-fresh", "expense", 3850, "生鲜", "买菜", "2026-12-01", 2),
            new Ledger.Entry("existing-income", "income", 500000, "工资", "", "2026-12-01", 3));
    assertEquals("🧸", Ledger.emoji("expense", "手办"));
    assertEquals(1, Ledger.filter(rows, "2026-12", false, "expense", "手办", ">100").size());
    assertEquals(1, Ledger.filter(rows, "2026-12", false, "expense", "玩具", ">100").size());
    assertEquals(
        "toy", Ledger.filter(rows, "2026-12", false, "all", "全部分类", "手办 >=129.90").get(0).id);
    assertEquals(0, Ledger.filter(rows, "2026-12", false, "expense", "手办", "<=129.89").size());
    assertEquals(Long.valueOf(12990), Ledger.byCategory(rows).get("手办"));
    assertEquals(16840, Ledger.total(rows, false));
    assertEquals(500000, Ledger.total(rows, true));
    Ledger.ImportData restored =
        Ledger.parse(
            Ledger.backup(rows, Collections.emptyMap(), "light", new JSONObject()).toString());
    assertEquals(3, restored.entries.size());
    assertEquals(0, restored.skipped);
    Ledger.Entry toy =
        Ledger.filter(restored.entries, "2026-12", false, "expense", "手办", "").get(0);
    assertEquals("toy", toy.id);
    assertEquals("手办", toy.category);
    assertEquals(12990, toy.amount);
    assertEquals("积木", toy.note);
    Ledger.Entry fresh =
        Ledger.filter(restored.entries, "2026-12", false, "expense", "生鲜", "").get(0);
    assertEquals("existing-fresh", fresh.id);
    assertEquals(3850, fresh.amount);
    Ledger.Entry income =
        Ledger.filter(restored.entries, "2026-12", false, "income", "工资", "").get(0);
    assertEquals("existing-income", income.id);
    assertEquals(500000, income.amount);
  }

  @Test
  public void oldToyExpenseAndNewCollectibleShareCategoryWithoutChangingFields() throws Exception {
    assertEquals("手办", Ledger.canonicalCategory("expense", "玩具"));
    assertEquals("手办", Ledger.canonicalCategory("expense", "手办"));
    assertEquals("玩具", Ledger.canonicalCategory("income", "玩具"));
    assertEquals("玩具车", Ledger.canonicalCategory("expense", "玩具车"));
    assertEquals(" 玩具", Ledger.canonicalCategory("expense", " 玩具"));
    Ledger.ImportData imported =
        Ledger.parse(
            "[{\"id\":\"old-toy\",\"type\":\"expense\",\"amount\":12990,\"cat\":\"玩具\",\"note\":\"玩具店购买，备注不改\",\"date\":\"2026-12-04\",\"ts\":1234},"
                + "{\"id\":\"new-collectible\",\"type\":\"expense\",\"amount\":5000,\"cat\":\"手办\",\"note\":\"新收藏\",\"date\":\"2026-12-04\",\"ts\":1235},"
                + "{\"id\":\"old-income\",\"type\":\"income\",\"amount\":3200,\"cat\":\"玩具\",\"note\":\"玩具收入\",\"date\":\"2026-12-04\",\"ts\":1236}]");
    List<Ledger.Entry> rows = imported.entries;
    Ledger.Entry old = Ledger.filter(rows, "2026-12", false, "expense", "手办", "=129.90").get(0);
    assertEquals("old-toy", old.id);
    assertEquals(12990, old.amount);
    assertEquals("手办", old.category);
    assertEquals("玩具店购买，备注不改", old.note);
    assertEquals("2026-12-04", old.date);
    assertEquals(1234, old.timestamp);
    assertEquals(2, Ledger.filter(rows, "2026-12", false, "expense", "玩具", "").size());
    assertEquals(1, Ledger.filter(rows, "2026-12", false, "income", "玩具", "").size());
    assertEquals(Long.valueOf(17990), Ledger.byCategory(rows).get("手办"));
    assertFalse(Ledger.byCategory(rows).containsKey("玩具"));
    assertEquals(2, Ledger.filter(rows, "2026-12", false, "all", "全部分类", "玩具").size());
    JSONObject preferences = new JSONObject().put("expense", "玩具").put("income", "玩具");
    JSONObject backup = Ledger.backup(rows, Collections.emptyMap(), "light", preferences);
    assertEquals(
        "手办", backup.getJSONObject("config").getJSONObject("lastCat").getString("expense"));
    assertEquals("玩具", backup.getJSONObject("config").getJSONObject("lastCat").getString("income"));
    assertEquals("玩具", preferences.getString("expense"));
    Ledger.ImportData restored = Ledger.parse(backup.toString());
    assertEquals(3, restored.entries.size());
    assertEquals(0, restored.skipped);
    Ledger.Entry restoredOld =
        Ledger.filter(restored.entries, "2026-12", false, "expense", "手办", "=129.90").get(0);
    assertEquals(old.json().toString(), restoredOld.json().toString());
  }

  @Test
  public void oldToyLegacyIdUsesOriginalCategoryBeforeCanonicalization() throws Exception {
    String original =
        "[{\"type\":\"expense\",\"amount\":2334,\"cat\":\"玩具\",\"note\":\"玩具店买手办\",\"date\":\"2026-10-02\",\"ts\":1722222222222}]";
    Ledger.Entry row = Ledger.parse(original).entries.get(0);
    assertEquals("legacy-1v5albizri4xm", row.id);
    assertEquals(
        "legacy-1v5albizri4xm",
        Ledger.legacyId("2026-10-02", 2334, "expense", "玩具", "玩具店买手办", 1722222222222L));
    assertEquals(
        "legacy-5jwxmp6xh0up",
        Ledger.legacyId("2026-10-02", 2334, "expense", "手办", "玩具店买手办", 1722222222222L));
    assertEquals("手办", row.category);
    assertEquals(2334, row.amount);
    assertEquals("玩具店买手办", row.note);
    assertEquals(1722222222222L, row.timestamp);
    Ledger.Entry repeated = Ledger.parse(original).entries.get(0);
    assertEquals(row.id, repeated.id);
    Ledger.Entry restored =
        Ledger.parse(
                Ledger.backup(
                        Collections.singletonList(row),
                        Collections.emptyMap(),
                        "light",
                        new JSONObject())
                    .toString())
            .entries
            .get(0);
    assertEquals(row.json().toString(), restored.json().toString());
  }

  @Test
  public void freshFoodExpenseKeepsCategoryAmountAndIdentityThroughBackup() throws Exception {
    List<Ledger.Entry> rows =
        Arrays.asList(
            new Ledger.Entry("fresh-food", "expense", 3850, "生鲜", "买菜", "2026-12-01", 1),
            entry("existing-meal", "expense", 1250, "2026-12-01", "午饭"),
            new Ledger.Entry("existing-income", "income", 800000, "工资", "", "2026-12-01", 3));
    assertEquals("🥬", Ledger.emoji("expense", "生鲜"));
    assertEquals(1, Ledger.filter(rows, "2026-12", false, "expense", "生鲜", ">30").size());
    assertEquals("fresh-food", Ledger.filter(rows, "2026-12", false, "all", "生鲜", "买菜").get(0).id);
    assertEquals(Long.valueOf(3850), Ledger.byCategory(rows).get("生鲜"));
    assertEquals(5100, Ledger.total(rows, false));
    assertEquals(800000, Ledger.total(rows, true));
    Ledger.ImportData restored =
        Ledger.parse(
            Ledger.backup(rows, Collections.emptyMap(), "light", new JSONObject()).toString());
    assertEquals(3, restored.entries.size());
    assertEquals(0, restored.skipped);
    Ledger.Entry fresh =
        Ledger.filter(restored.entries, "2026-12", false, "expense", "生鲜", "").get(0);
    assertEquals("fresh-food", fresh.id);
    assertEquals("生鲜", fresh.category);
    assertEquals(3850, fresh.amount);
    assertEquals("买菜", fresh.note);
    Ledger.Entry meal =
        Ledger.filter(restored.entries, "2026-12", false, "expense", "餐饮", "").get(0);
    assertEquals("existing-meal", meal.id);
    assertEquals(1250, meal.amount);
    Ledger.Entry income =
        Ledger.filter(restored.entries, "2026-12", false, "income", "工资", "").get(0);
    assertEquals("existing-income", income.id);
    assertEquals(800000, income.amount);
  }

  @Test
  public void financeExpenseAndIncomeRemainSeparateInTotalsAndBackup() throws Exception {
    List<Ledger.Entry> rows =
        Arrays.asList(
            new Ledger.Entry("investment", "expense", 100000, "理财", "投入", "2026-11-03", 1),
            new Ledger.Entry("return", "income", 3000, "理财", "收益", "2026-11-03", 2));
    assertEquals(100000, Ledger.total(rows, false));
    assertEquals(3000, Ledger.total(rows, true));
    assertEquals(Long.valueOf(100000), Ledger.byCategory(rows).get("理财"));
    assertEquals(1, Ledger.filter(rows, "2026-11", false, "expense", "理财", "").size());
    assertEquals(1, Ledger.filter(rows, "2026-11", false, "income", "理财", "").size());
    Ledger.ImportData restored =
        Ledger.parse(
            Ledger.backup(rows, Collections.emptyMap(), "light", new JSONObject()).toString());
    assertEquals(2, restored.entries.size());
    assertEquals(
        "investment",
        Ledger.filter(restored.entries, "2026-11", false, "expense", "理财", "").get(0).id);
    assertEquals(
        "return", Ledger.filter(restored.entries, "2026-11", false, "income", "理财", "").get(0).id);
  }

  @Test
  public void retiredExpenseCategoriesRemainEditableFilterableAndRestorable() throws Exception {
    Ledger.ImportData original =
        Ledger.parse(
            "[{\"id\":\"old-water\",\"type\":\"expense\",\"amount\":1234,\"cat\":\"水电\",\"note\":\"旧记录\",\"date\":\"2026-10-18\",\"ts\":1},"
                + "{\"id\":\"old-pet\",\"type\":\"expense\",\"amount\":5678,\"cat\":\"宠物\",\"note\":\"旧记录\",\"date\":\"2026-10-19\",\"ts\":2}]");
    assertEquals(2, original.entries.size());
    assertEquals(0, original.skipped);
    Ledger.Entry water =
        Ledger.filter(original.entries, "2026-10", false, "expense", "水电", "").get(0);
    Ledger.Entry pet =
        Ledger.filter(original.entries, "2026-10", false, "expense", "宠物", "").get(0);
    assertEquals("old-water", water.id);
    assertEquals("old-pet", pet.id);
    assertEquals(Long.valueOf(1234), Ledger.byCategory(original.entries).get("水电"));
    assertEquals(Long.valueOf(5678), Ledger.byCategory(original.entries).get("宠物"));
    Ledger.Entry edited =
        new Ledger.Entry(
            water.id, water.type, 1500, water.category, "更新备注", water.date, water.timestamp);
    assertEquals("水电", edited.json().getString("cat"));
    Ledger.ImportData restored =
        Ledger.parse(
            Ledger.backup(
                    Arrays.asList(edited, pet), Collections.emptyMap(), "light", new JSONObject())
                .toString());
    assertEquals(2, restored.entries.size());
    Ledger.Entry restoredWater =
        Ledger.filter(restored.entries, "2026-10", false, "expense", "水电", "").get(0);
    Ledger.Entry restoredPet =
        Ledger.filter(restored.entries, "2026-10", false, "expense", "宠物", "").get(0);
    assertEquals("old-water", restoredWater.id);
    assertEquals(1500, restoredWater.amount);
    assertEquals("更新备注", restoredWater.note);
    assertEquals("old-pet", restoredPet.id);
    assertEquals(5678, restoredPet.amount);
    assertEquals(1234, water.amount);
  }

  @Test
  public void pinHashIsSaltedAndDoesNotContainPin() throws Exception {
    String first = PinLock.encode("123456"), second = PinLock.encode("123456");
    assertNotEquals(first, second);
    assertTrue(PinLock.verify("123456", first));
    assertFalse(PinLock.verify("1234", first));
    assertFalse(PinLock.verify("bad", first));
    assertFalse(PinLock.verify("123456", "corrupt"));
  }
}
