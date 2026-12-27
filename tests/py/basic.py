print(1, 2.0, "x", True, None, [1, 'a', 2.5, None], (1,), (1, 2), {'a': 1, 2: [3]})
print(1e16, 1e15, 1.5e300, 1e-7, 0.0001, 123456789.123, -0.0, 1e22, 5e-324)
print(7 // 2, -7 // 2, 7 // -2, 7 % 3, -7 % 3, 7 % -3, -7.5 // 2, -7.5 % 2, 7.5 % -2)
print(2 ** 10, 2 ** -1, 2.0 ** 3, -2 ** 2, (-2) ** 2, 2 ** 3 ** 2)
print(round(2.5), round(3.5), round(-2.5), round(2.675, 2), round(1.005, 2), round(3.14159, 3), round(5, 2))
print(int(3.9), int(-3.9), int("42"), float("2.5"), str(5) + "a", bool([]), bool([0]))
print(1 < 2 < 3, 3 > 2 > 2, 1 == 1.0, True == 1, "a" < "b", [1, 2] < [1, 3], (1, 2) == (1, 2))
print(not 1 == 2, not True or True, 1 and 2, 0 and 2, 0 or 3, 1 or 3, None or "x")
print("abc"[0], "привет"[1], "привет"[-1], "привет"[1:4], "привет"[::-1], [1, 2, 3, 4][::2], [1, 2, 3][::-1], [1,2,3,4,5][-3:-1])
print(5 & 3, 5 | 3, 5 ^ 3, ~5, 1 << 4, 256 >> 3, -9 >> 1)
print(max(1, 5, 3), min([4, 2, 8]), sum([1, 2, 3]), sum([0.1, 0.2]), abs(-5), abs(-2.5), len("привет"))
print(max([1, 2.5]), min("hello"), sorted([3, 1, 2]), sorted("bca"), list(range(5)), list(range(5, 0, -2)), range(3))
print(list(reversed([1, 2, 3])), list(enumerate(["a", "b"])), list(zip([1, 2], ["x", "y"])), any([0, 1]), all([1, 0]), any([]), all([]))
x = [5, 3, 8]
x.append(1); x.insert(1, 99); x.remove(3); print(x, x.pop(), x.pop(0), x, x.index(8), x.count(99))
x.sort(); x.reverse(); x.extend([1, 2]); print(x, 8 in x, 77 not in x)
x.sort(reverse=True); print(x, sorted(x, reverse=True))
s = "Привет, Мир"
print(s.upper(), s.lower(), s.split(", "), " a b ".strip(), s.replace("и", "ы"), s.find("Мир"), s.find("нет"), "-".join(["a", "b"]))
print("a b  c".split(), s.startswith("При"), s.endswith("мир"), "123".isdigit(), "12a".isdigit(), "abcabc".count("bc"))
d = {"a": 1, "b": 2}
d["c"] = 3; d["a"] += 10
print(d, d.get("z"), d.get("z", 5), "a" in d, list(d.keys()), list(d.values()), len(d))
for k in d: print(k, d[k])
for k, v in d.items(): print(k, v)
print(f"{3.14159:.2f} {5:03d} {5:>5}|{5:<5}|{'ab':>5}|{'ab':^6}|{0.256:.1%} {-5:04d} {x} {'q'} {2 + 3} {{}}")
print(f"{12345.678:.0f} {2.5:.0f} {3.5:.0f} {1:.2f} {True} {None} {+7:+d} {1.0} {10 / 4}")
a = b = 5
a += 1; b -= 2; a *= 3; b /= 2; a //= 4; a %= 3; b **= 2
print(a, b)
m = [[0] * 3 for i in range(2)]
m[0][1] = 5; m[1][2] += 7
print(m, [i * j for i in range(3) for j in range(1)] if False else "ok")
print([c for c in "привет" if c != "и"], [a + b for a, b in [(1, 2), (3, 4)]])
print("да" if 5 > 3 else "нет", 1 if 0 else 2 if 0 else 3)
print('it\'s', "tab\tx", 'a"b', ["it's", 'a"b', "a\nb"])
print(10 / 2, 10 // 2, 7 / 2, 1 / 3, 2 / 3, 100 * 1.1, 0.1 + 0.2, 1 - 0.9)
print([] or "пусто", [1] + [2], [0] * 3, "ab" * 2, 3 * "x", () , [[]])
print(1 if [] == [] else 0, None is None, None == 0, 5 is not None)
