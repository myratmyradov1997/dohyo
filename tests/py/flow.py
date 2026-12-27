def fact(n):
    if n <= 1:
        return 1
    return n * fact(n - 1)

def fib(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a

def many(a, b=2, c=3):
    return a * 100 + b * 10 + c

def nothing():
    pass

total = 0
def add(x):
    global total
    total += x
    return total

print(fact(15), fib(50), many(1), many(1, 5), many(1, 5, 6), many(1, c=9), many(a=4, b=1), nothing())
add(5); add(7); print(total)
for i in range(3):
    for j in range(3):
        if j == 1: continue
        if i == 2: break
        print(i, j)
    else:
        print("без break", i)
n = 10
while n > 0:
    n -= 3
    if n == 4: continue
    if n == 1: break
else:
    print("не напечатается")
print(n)
while n < 5: n += 1
else: print("конец", n)
def early(xs):
    for x in xs:
        for y in x:
            if y > 3:
                return y
    return None
print(early([[1, 2], [3, 4], [5]]), early([]))
def bubble(xs):
    xs = xs[:]
    for i in range(len(xs)):
        for j in range(len(xs) - 1 - i):
            if xs[j] > xs[j + 1]:
                xs[j], xs[j + 1] = xs[j + 1], xs[j]
    return xs
data = [5, 2, 9, 1, 5, 6]
print(bubble(data), data)
primes = []
k = 2
while len(primes) < 15:
    for p in primes:
        if k % p == 0:
            break
    else:
        primes.append(k)
    k += 1
print(primes)
x = 5 if len(primes) > 3 else 6; print(x)
if x == 5 and \
   k > 3:
    print("перенос")
z = (1 +
     2 +
     3)
print(z)
words = {}
for w in "a b a c b a".split():
    if w in words:
        words[w] += 1
    else:
        words[w] = 1
print(words)
счёт = 3
счёт += 1
print(f"счёт: {счёт}")
i = 0
res = []
for i in range(3): res.append(i ** 2)
print(res, i)
t = (1, 2, 3); a, b, c = t; print(a + b + c, t[1], len(t))
print([[x * y for x in range(3)] for y in range(3)])
def outer(v):
    return [v + q for q in range(3)]
print(outer(10))
print(sum([i for i in range(101)]), max([len(w) for w in ["a", "bbb", "cc"]]))
